const test=require('node:test');
const assert=require('node:assert/strict');
const {refillRate}=require('../src/economicForecast');
test('ignores overlapping and incomplete refill observations',()=>{
 assert.equal(refillRate([{status:'overlap',cost:800,fullTicks:1}]),null);
 assert.equal(refillRate([{status:'full',capacity:800,before:800,cost:800,fullTicks:40},{status:'tracking',cost:200}]),20);
});
