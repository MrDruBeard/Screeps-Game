'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {freshness,excerpt,selectTests,nextTask,audit,benchmark}=require('../scripts/ai-workflow-audit');
test('freshness rejects stale and future telemetry and mismatched SHA',()=>{assert.equal(freshness({head:'a',indexSha:'b',capturedAt:'invalid'}).indexCurrent,false);assert.equal(freshness({head:'a',indexSha:'a',capturedAt:new Date(2000).toISOString(),now:1000}).telemetryCurrent,false);});
test('bounded excerpts reject traversal',()=>assert.throws(()=>excerpt('../AGENTS.md',1,2)));
test('test selection includes reverse dependencies and retains full validation',()=>{const r=selectTests(['src/a.js'],[{file:'src/a.js',requires:[],candidateTests:['a']},{file:'src/b.js',requires:['./a'],candidateTests:['b']}]);assert.deepEqual(r.candidateTests,['a','b']);assert.equal(r.fullValidationRequired,true);});
test('task queue respects pause and explicit approval',()=>{assert.equal(nextTask([{id:'a',category:'gameplay',approved:true,state:'ready',priority:1},{id:'b',category:'efficiency',approved:false,state:'ready',priority:2}]),null);});
test('audit and benchmark report actual repository metrics',()=>{assert.ok(audit().withinBudget);assert.ok(benchmark().modules>0);});

test('current instructions preserve live operation and single repository policy',()=>{const r=audit();assert.equal(r.pauseRecorded,false);assert.equal(r.gameplayResumed,true);assert.equal(r.uploadApprovalRecorded,true);assert.equal(r.singleRepository,true);assert.equal(r.liveOperationRecorded,true);});

test('bare and relative dependents traverse cycles once and exclude unresolved packages', () => {
  const entries = [
    ['leaf', ['../src/middle.js']], ['middle', ['base']], ['base', ['./leaf']],
    ['other', ['missing', 'pkg/base', '@org/base', 'node:base', '../base', 'fs']],
    ['fs', []]
  ].map(([name, requires]) => ({file:'src/'+name+'.js', requires, candidateTests:[name]}));
  assert.deepEqual(selectTests(['src/base.js','tests/new.js'], entries), {
    candidateTests:['base','leaf','middle','tests/new.js'], fullValidationRequired:true
  });
  assert.deepEqual(selectTests(['src/fs.js','src/missing.js'], entries).candidateTests, ['fs']);
});

test('index links differently named tests and locates parser-supported functions', t => {
  const fs = require('node:fs'), path = require('node:path');
  const {index} = require('../scripts/ai-code-index');
  const {locate} = require('../scripts/ai-workflow-audit');
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ai-index-'));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  for (const dir of ['src','tests']) fs.mkdirSync(path.join(root,dir));
  fs.writeFileSync(path.join(root,'src/core.js'), `const arrow=()=>1, bound=function(){};
    const o={method(){}, prop:()=>2}; // require('fake')
    require ( 'missing' );`);
  fs.writeFileSync(path.join(root,'tests/regression.js'), "require('../src/core.js')");
  fs.writeFileSync(path.join(root,'tests/package.js'), "require('core')");
  const [entry] = index(root);
  assert.deepEqual(entry.requires,['missing']);
  assert.deepEqual(entry.functions,['arrow','bound','method','prop']);
  assert.deepEqual(entry.candidateTests,['tests/regression.js']);
  assert.deepEqual(locate('method',root),[{file:'src/core.js',line:2}]);
});

test('checkpoint names the next approved efficiency task while gameplay is paused', () => {
  const tasks = require('../docs/ai-task-queue.json');
  const status = require('node:fs').readFileSync('STATUS.md','utf8');
  const report = audit();
  assert.ok(report.withinBudget && report.checkpointWithinBudget && report.hasNext);
  if (report.pauseRecorded && nextTask(tasks)) {
    assert.ok(status.includes('Next: ' + nextTask(tasks).id + '.'));
  }
});

test('VM filename hints only match literal joins to indexed source files', t => {
  const fs = require('node:fs'), path = require('node:path');
  const {index} = require('../scripts/ai-code-index');
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'vm-index-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  for (const dir of ['src','tests']) fs.mkdirSync(path.join(root,dir));
  fs.writeFileSync(path.join(root,'src/role.worker.js'), "path.join(__dirname, '../src/role.worker.js')");
  fs.writeFileSync(path.join(root,'tests/assigned.js'), `
    const file = path.join(__dirname, '..', 'src', 'role.worker.js');
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), context);
    throw Error('must never run');`);
  fs.writeFileSync(path.join(root,'tests/inline.js'), `
    fs.readFileSync(path.join(__dirname, '../src/role.worker.js'));
    path.join(__dirname, '../src/role.worker.js');`);
  fs.writeFileSync(path.join(root,'tests/unrelated.js'), `
    // path.join(__dirname, '../src/role.worker.js')
    "path.join(__dirname, '../src/role.worker.js')";
    path.join(__dirname, '..', 'src', name + '.js');
    path.join(__dirname, '../src/missing.js');
    path.join(__dirname, '../other/../src/role.worker.js');
    path.join(__dirname, '/src/role.worker.js');
    path.join(base, '../src/role.worker.js');
    other.join(__dirname, '../src/role.worker.js');
    path[join](__dirname, '../src/role.worker.js');`);
  const entries = index(root);
  assert.deepEqual(entries[0].requires, []);
  assert.deepEqual(selectTests(['src/role.worker.js'], entries), {
    candidateTests:['tests/assigned.js','tests/inline.js'], fullValidationRequired:true
  });
});

test('container maintenance is recommended for both VM fixtures', () => {
  const entries = require('../scripts/ai-code-index').index();
  for (const file of ['src/utils.js', 'src/role.builder.js']) {
    const result = selectTests([file], entries);
    assert.ok(result.candidateTests.includes('tests/container-maintenance.test.js'), file);
    assert.equal(result.fullValidationRequired, true);
  }
});
