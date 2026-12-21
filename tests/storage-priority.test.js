const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
test('RCL4 storage receives first three available builders',()=>{
 const module={exports:{}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/role.builder.js'),'utf8'),{module,require:()=>({}),Game:{time:100},STRUCTURE_CONTAINER:'container'});
 const storage={id:'s',structureType:'storage',progressTotal:30000,progress:0};
 const extension={id:'e',structureType:'extension',progressTotal:3000,progress:0};
 const choose=()=>module.exports.chooseSite({room:{name:'W19N23',controller:{level:4}},memory:{},pos:{findClosestByPath:sites=>sites[0],getRangeTo:s=>s===storage?10:1}},[storage,extension]);
 assert.equal(choose(),storage);assert.equal(choose(),storage);assert.equal(choose(),storage);assert.equal(choose(),extension);
});
