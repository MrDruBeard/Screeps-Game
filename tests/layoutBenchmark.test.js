const test=require('node:test');
const assert=require('node:assert/strict');
const {compareCapturedRoom}=require('../src/layoutOptimizer');
const layout=require('./fixtures/layout-W19N23.json');
test('captured W19N23 equal capacity benchmark',()=>{
 const result=compareCapturedRoom(layout,20);
 assert.equal(result.existing.extensions.length,20);
 assert.equal(result.existing.score.feasible,true);
 assert.ok(result.alternatives.some(c=>c.score.feasible));
 assert.ok(result.best.score.travel<=result.existing.score.travel);
 console.log('LAYOUT_BENCHMARK '+JSON.stringify({existing:result.existing.score,alternatives:result.alternatives.map(c=>({strategy:c.strategy,...c.score}))}));
});
