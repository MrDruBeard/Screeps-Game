'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {freshness,excerpt,selectTests,nextTask,audit,benchmark}=require('../scripts/ai-workflow-audit');
test('freshness rejects stale and future telemetry and mismatched SHA',()=>{assert.equal(freshness({head:'a',indexSha:'b',capturedAt:'invalid'}).indexCurrent,false);assert.equal(freshness({head:'a',indexSha:'a',capturedAt:new Date(2000).toISOString(),now:1000}).telemetryCurrent,false);});
test('bounded excerpts reject traversal',()=>assert.throws(()=>excerpt('../AGENTS.md',1,2)));
test('test selection includes reverse dependencies and retains full validation',()=>{const r=selectTests(['src/a.js'],[{file:'src/a.js',requires:[],candidateTests:['a']},{file:'src/b.js',requires:['./a'],candidateTests:['b']}]);assert.deepEqual(r.candidateTests,['a','b']);assert.equal(r.fullValidationRequired,true);});
test('task queue respects pause and explicit approval',()=>{assert.equal(nextTask([{id:'a',category:'gameplay',approved:true,state:'ready',priority:1},{id:'b',category:'efficiency',approved:false,state:'ready',priority:2}]),null);});
test('audit and benchmark report actual repository metrics',()=>{assert.ok(audit().withinBudget);assert.ok(benchmark().modules>0);});

test('current instructions preserve live operation and single repository policy',()=>{const r=audit();assert.equal(r.pauseRecorded,true);assert.equal(r.singleRepository,true);assert.equal(r.liveOperationRecorded,true);});
