'use strict';

const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');

test('startup checks and explicit-index context work without Acorn', t => {
  const load = Module._load;
  const missingAcorn = Object.assign(new Error("Cannot find module 'acorn'"), {code: 'MODULE_NOT_FOUND'});
  const loadWithoutAcorn = t.mock.method(Module, '_load', function(request, ...args) {
    if (request === 'acorn') throw missingAcorn;
    return load.call(this, request, ...args);
  });

  const {nextTask, audit, freshness} = require('../scripts/ai-workflow-audit');
  const {context} = require('../scripts/ai-context');
  const {inspect} = require('../scripts/ai-code-index');

  const task = {id: 'resume', category: 'efficiency', priority: 1, state: 'ready', approved: true};
  assert.deepEqual(nextTask([task]), task);
  assert.equal(audit(path.join(__dirname, '..')).decisionRecordPresent, true);
  assert.equal(freshness({head: 'revision', indexSha: 'revision'}).indexCurrent, true);

  const entry = {file: 'src/economy.js', candidateTests: ['tests/economy.test.js']};
  const selected = context('economy', [entry]);
  assert.deepEqual(selected.modules, [entry]);
  assert.deepEqual(selected.tests, entry.candidateTests);
  assert.equal(loadWithoutAcorn.mock.calls.filter(call => call.arguments[0] === 'acorn').length, 0);

  assert.throws(() => inspect('function example() {}'), {
    message: /Run npm install in the repository/,
    cause: missingAcorn,
  });
});
