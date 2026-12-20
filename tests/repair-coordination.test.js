const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
test('repairers claim distinct targets and reset claims next tick',()=>{
 const context={require:()=>({}),module:{exports:{}},Game:{time:1}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/role.repairer.js'),'utf8'),context);
 const {chooseTarget}=context.module.exports;
 const a={id:'a',structureType:'container',hits:100,hitsMax:1000};
 const b={id:'b',structureType:'road',hits:200,hitsMax:1000};
 const creep={pos:{getRangeTo:()=>1}};
 assert.equal(chooseTarget([a,b],creep).id,'a');
 assert.equal(chooseTarget([a,b],creep).id,'b');
 assert.equal(chooseTarget([a,b],creep),undefined);
 context.Game.time++;
 assert.equal(chooseTarget([a,b],creep).id,'a');
});
