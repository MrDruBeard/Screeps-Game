const test=require('node:test');
const assert=require('node:assert/strict');
const {scoreExtensions}=require('../src/layoutOptimizer');
const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
test('shared access reduces refill stops',()=>{
 const result=scoreExtensions([{x:11,y:10},{x:11,y:11},{x:10,y:11}],{x:10,y:10},()=>true,distance);
 assert.equal(result.feasible,true);assert.equal(result.stops,1);assert.equal(result.travel,0);assert.equal(result.transfers,3);
});
test('inaccessible layout is rejected',()=>{
 assert.equal(scoreExtensions([{x:11,y:10}],{x:10,y:10},()=>false,distance).feasible,false);
 assert.equal(scoreExtensions([{x:11,y:10}],{x:10,y:10},()=>true,()=>Infinity).feasible,false);
});

test('candidate generation compares three strategies and respects reserved tiles',()=>{
 const {candidates}=require('../src/layoutOptimizer');
 const tiles=[];for(let x=8;x<=14;x++)for(let y=8;y<=14;y++)tiles.push({x,y});
 const result=candidates(tiles,{x:10,y:10},6,p=>p.x!==10,()=>true,distance);
 assert.equal(result.length,3);
 for(const c of result){assert.equal(c.extensions.length,6);assert.ok(c.extensions.every(p=>p.x!==10));assert.equal(new Set(c.extensions.map(p=>p.x+':'+p.y)).size,6);}
});

test('weighted path avoids expensive swamp and rejects sealed destinations',()=>{
 const {pathCosts,evaluateLayout}=require('../src/layoutOptimizer');
 const cost=p=>p.x===11&&p.y===10?10:1;
 assert.equal(pathCosts(cost)({x:10,y:10},{x:12,y:10}),2);
 const sealed=p=>p.x===10&&p.y===10?1:Infinity;
 assert.equal(evaluateLayout([{x:15,y:15}],{x:10,y:10},sealed).feasible,false);
});
test('candidate extensions obstruct travel',()=>{
 const {evaluateLayout}=require('../src/layoutOptimizer');
 assert.equal(evaluateLayout([{x:10,y:10}],{x:10,y:10},()=>1).feasible,false);
});

test('captured room adapter preserves roads and non-extension footprints',()=>{
 const {compareCapturedRoom}=require('../src/layoutOptimizer');
 const layout={terrainMap:'0'.repeat(2500),structures:[{type:'spawn',x:25,y:25},{type:'road',x:24,y:24},{type:'storage',x:26,y:25}],sites:[],sources:[{x:20,y:20}],controller:{x:30,y:30}};
 const result=compareCapturedRoom(layout,6);
 assert.equal(result.alternatives.length,3);
 for(const c of result.alternatives)assert.ok(c.extensions.every(p=>![ '25:25','24:24','26:25','20:20','30:30'].includes(p.x+':'+p.y)));
 assert.equal(compareCapturedRoom({...layout,terrainMap:''}),null);
});
