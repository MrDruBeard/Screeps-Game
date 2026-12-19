'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { isBuiltin } = require('node:module');

// VM tests often store the filename before reading it. Treat a literal join
// as a candidate hint only. Never evaluate code or open a path from a test.
function staticSourcePath({callee, arguments: args}) {
  if (callee.type !== 'MemberExpression' || callee.computed ||
      callee.object.name !== 'path' || callee.property.name !== 'join' ||
      args[0]?.name !== '__dirname') return;
  const parts = args.slice(1);
  if (!parts.every(part => part.type === 'Literal' && typeof part.value === 'string')) return;
  const request = parts.map(part => part.value).join('/');
  if (/^\.\.\/src\/[\w$-][\w$.-]*\.js$/.test(request)) return request;
}

function inspect(source, {includePaths = true} = {}) {
  let acorn;
  try {
    acorn = require('acorn');
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND' || !error.message.startsWith("Cannot find module 'acorn'")) throw error;
    throw new Error('Source inspection requires Acorn. Run npm install in the repository to install the development dependencies.', {cause: error});
  }
  const functions = [], imports = new Set(), paths = includePaths ? new Set() : null;
  const callable = node => ['ArrowFunctionExpression', 'FunctionExpression'].includes(node?.type);
  function walk(node) {
    if (!node?.type) return;
    let name;
    if (node.type === 'FunctionDeclaration') name = node.id?.name;
    if (node.type === 'VariableDeclarator' && callable(node.init)) name = node.id.name;
    if (node.type === 'Property' && !node.computed && callable(node.value))
      name = node.key.name ?? node.key.value;
    if (typeof name === 'string') functions.push({name, node});
    if (node.type === 'CallExpression' && node.callee.name === 'require' &&
        node.arguments.length === 1 && typeof node.arguments[0].value === 'string')
      imports.add(node.arguments[0].value);
    if (paths && node.type === 'CallExpression') {
      const request = staticSourcePath(node);
      if (request) paths.add(request);
    }
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) child.forEach(walk);
      else if (child?.type) walk(child);
    }
  }
  walk(acorn.parse(source, {ecmaVersion: 'latest', locations: true}));
  return {functions, requires: [...imports], paths: paths ? [...paths] : []};
}

// Only Screeps source modules use bare local names. Tests run under Node.
function resolveLocal(file, request, files) {
  let target;
  if (/^\.\.?\//.test(request)) target = path.posix.join(path.posix.dirname(file), request);
  else if (file.startsWith('src/') && /^[\w$-][\w$.-]*$/.test(request) && !isBuiltin(request))
    target = 'src/' + request;
  else return;
  if (!target.endsWith('.js')) target += '.js';
  if (files.has(target)) return target;
}

function index(root = '.') {
  const list = dir => fs.readdirSync(path.join(root, dir)).filter(n => n.endsWith('.js')).sort().map(n => dir + '/' + n);
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const files = new Set(list('src'));
  const tests = list('tests').map(file => {
    const {requires, paths} = inspect(read(file));
    return {file, imports: [...requires, ...paths].map(r => resolveLocal(file, r, files))};
  });
  return [...files].map(file => {
    const source = read(file);
    const {functions, requires} = inspect(source, {includePaths: false});
    const stem = path.basename(file, '.js').toLowerCase();
    const candidateTests = tests.filter(t => t.imports.includes(file) ||
      path.basename(t.file).toLowerCase().includes(stem)).map(t => t.file);
    return {file, lines: source.split('\n').length, functions: functions.map(f => f.name), requires, candidateTests};
  });
}
if (require.main === module) {
  const query = process.argv[2]?.toLowerCase();
  console.log(JSON.stringify(index().filter(x => !query || JSON.stringify(x).toLowerCase().includes(query))));
}
module.exports = {index, inspect, resolveLocal};
