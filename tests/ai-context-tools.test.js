'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {context}=require('../scripts/ai-context'),{checkpoint}=require('../scripts/ai-checkpoint'),{score,compareRouting}=require('../scripts/ai-efficiency-score');
test('context selects relevant modules and deduplicates tests',()=>{const c=context('economy',[{file:'src/economy.js',candidateTests:['a','a']},{file:'src/traffic.js'}]);assert.equal(c.modules.length,1);assert.deepEqual(c.tests,['a']);assert.throws(()=>context('unknown',[]));});
test('checkpoint requires explicit next action and blockers',()=>{assert.throws(()=>checkpoint({},'next'));assert.equal(checkpoint({head:'abc'},'next','none').head,'abc');});
test('score compares equivalent tasks and preserves unknown metrics',()=>{const s=score({task:'x',retrievedBytes:100},{task:'x',retrievedBytes:10});assert.equal(s.metrics.retrievedBytes.reductionPercent,90);assert.equal(s.metrics.toolCalls,null);assert.throws(()=>score({task:'x'},{task:'y'}));});

function routingRecords() {
  const common = {
    task: 'economy',
    revision: 'abc123',
    acceptanceChecks: ['unit tests', 'output check'],
    result: { status: 'passed', signature: 'economy-output-v1' },
  };
  return [
    { ...common, route: 'direct', toolCalls: 3, modelCalls: 2, delegations: 0, testRuns: 1, retrievedBytes: 105, elapsedMs: 800.5 },
    { ...common, route: 'delegated', acceptanceChecks: ['output check', 'unit tests'], toolCalls: 5, modelCalls: null, delegations: 1, retries: 0, testRuns: 1, retrievedBytes: 42, elapsedMs: 1200 },
  ];
}

test('routing compares observed metrics and preserves missing measurements by route', () => {
  const comparison = compareRouting(...routingRecords());
  assert.equal(comparison.task, 'economy');
  assert.equal(comparison.revision, 'abc123');
  assert.deepEqual(comparison.acceptanceChecks, ['output check', 'unit tests']);
  assert.deepEqual(comparison.result, { status: 'passed', signature: 'economy-output-v1' });
  assert.deepEqual(comparison.metrics, {
    toolCalls: { direct: 3, delegated: 5, delta: 2 },
    modelCalls: { direct: 2, delegated: null, delta: null },
    delegations: { direct: 0, delegated: 1, delta: 1 },
    retries: { direct: null, delegated: 0, delta: null },
    testRuns: { direct: 1, delegated: 1, delta: 0 },
    retrievedBytes: { direct: 105, delegated: 42, delta: -63 },
    elapsedMs: { direct: 800.5, delegated: 1200, delta: 399.5 },
  });
});

test('routing rejects invalid and incomparable run records', () => {
  const [direct, delegated] = routingRecords();
  assert.throws(() => compareRouting(delegated, direct), /direct record/);
  for (const override of [{ task: 'resume' }, { revision: 'fed234' }]) {
    assert.throws(() => compareRouting(direct, { ...delegated, ...override }), /task and revision/);
  }
  assert.throws(() => compareRouting(direct, { ...delegated, acceptanceChecks: ['output check'] }), /Equivalent acceptance/);
  assert.throws(() => compareRouting(direct, { ...delegated, acceptanceChecks: ['unit tests', 'unit tests'] }), /unique acceptance/);
  assert.throws(() => compareRouting(direct, { ...delegated, result: { ...delegated.result, status: 'failed' } }), /successful result/);
  assert.throws(() => compareRouting(direct, { ...delegated, result: { ...delegated.result, signature: 'different output' } }), /Equivalent successful/);
  for (const [key, value] of [['elapsedMs', -1], ['toolCalls', 0.5], ['modelCalls', '2'], ['retrievedBytes', Infinity]]) {
    assert.throws(() => compareRouting(direct, { ...delegated, [key]: value }), new RegExp(`Invalid ${key}`));
  }
  assert.throws(() => compareRouting(direct, { ...delegated, delegations: 0 }), /Delegation count/);
});
