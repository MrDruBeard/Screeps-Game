'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync('src/main.js','utf8');
test('only the four matching old walls once in a quiet owned room',()=>{
 const calls=[],walls=[[44,20,16803421],[6,27,8459691],[5,28,7900101],[45,21,5550051],
 ...Array(141).fill([1,1,123])].map(([x,y,hits])=>({pos:{x,y},hits,structureType:'constructedWall',destroy(){calls.push([x,y]);return 0;}}));
 const ctx={module:{exports:{}},Game:{time:84978100,shard:{name:'shard3'}},FIND_STRUCTURES:1,STRUCTURE_WALL:'constructedWall',FIND_HOSTILE_CREEPS:2,FIND_HOSTILE_POWER_CREEPS:3,FIND_NUKES:4,OK:0};
 vm.runInNewContext(source,ctx);
 let hostile=true;
 const room={name:'W19N23',controller:{my:true},memory:{},find:k=>k===1?walls:hostile?[{}]:[]};
 ctx.clearReviewedRoads(room);hostile=false;
 walls[0].hits--;ctx.clearReviewedRoads(room);walls[0].hits++;
 ctx.clearReviewedRoads({...room,name:'W1N1'});
 assert.equal(calls.length,0);
 ctx.clearReviewedRoads(room);ctx.clearReviewedRoads(room);
 assert.deepEqual(calls,[[44,20],[6,27],[5,28],[45,21]]);
});
