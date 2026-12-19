'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {context}=require('../scripts/ai-context'),{checkpoint}=require('../scripts/ai-checkpoint'),{score}=require('../scripts/ai-efficiency-score');
test('context selects relevant modules and deduplicates tests',()=>{const c=context('economy',[{file:'src/economy.js',candidateTests:['a','a']},{file:'src/traffic.js'}]);assert.equal(c.modules.length,1);assert.deepEqual(c.tests,['a']);assert.throws(()=>context('unknown',[]));});
test('checkpoint requires explicit next action and blockers',()=>{assert.throws(()=>checkpoint({},'next'));assert.equal(checkpoint({head:'abc'},'next','none').head,'abc');});
test('score compares equivalent tasks and preserves unknown metrics',()=>{const s=score({task:'x',retrievedBytes:100},{task:'x',retrievedBytes:10});assert.equal(s.metrics.retrievedBytes.reductionPercent,90);assert.equal(s.metrics.toolCalls,null);assert.throws(()=>score({task:'x'},{task:'y'}));});
