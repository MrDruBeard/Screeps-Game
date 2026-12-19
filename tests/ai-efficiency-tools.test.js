'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {preflight}=require('../scripts/ai-preflight'),{index}=require('../scripts/ai-code-index'),{compare}=require('../scripts/ai-regression');
test('preflight tolerates missing external tools',()=>{const p=preflight(()=>null,()=> 'Next: test');assert.equal(p.digest,null);assert.equal(p.openPRs,null);assert.equal(p.status,'Next: test');});
test('index identifies source modules',()=>{const i=index();assert.ok(i.some(x=>x.file==='src/main.js'));assert.ok(i.every(x=>x.lines>0));});
test('regression requires advancing ticks and preserves unknown values',()=>{const a={shard:'shard3',heartbeat:{tick:1},rooms:[{room:'A',layoutTick:1,roads:2}]};const b={shard:'shard3',heartbeat:{tick:2},rooms:[{room:'A',layoutTick:2,roads:4}]};assert.equal(compare(a,b).rooms[0].roadsDelta,2);assert.equal(compare(a,b).rooms[0].energyDelta,null);assert.throws(()=>compare(b,a));});
