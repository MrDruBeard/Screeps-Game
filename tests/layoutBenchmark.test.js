const test=require('node:test');
const assert=require('node:assert/strict');
const {compareCapturedRoom}=require('../src/layoutOptimizer');
const layout=require('./fixtures/layout-W19N23.json');
test('captured W19N23 equal capacity benchmark',()=>{
 const result=compareCapturedRoom(layout,20);
 assert.equal(result.existing.extensions.length,20);
 assert.equal(result.existing.score.feasible,true);
 assert.ok(result.alternatives.some(c=>c.score.feasible));
 assert.equal(result.best.strategy,'existing');
 assert.equal(result.best.score.travel,28);
 console.log('LAYOUT_BENCHMARK '+JSON.stringify({existing:result.existing.score,alternatives:result.alternatives.map(c=>({strategy:c.strategy,...c.score}))}));
});
