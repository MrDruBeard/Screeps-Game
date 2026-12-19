'use strict';
const fs=require('node:fs');
function score(before,after){
 if(!before.task||before.task!==after.task)throw Error('Equivalent task identifiers required');
 const metrics={};
 for(const key of ['retrievedBytes','toolCalls','testRuns','elapsedMs']){
 const a=before[key],b=after[key];metrics[key]=Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>=0?{before:a,after:b,reductionPercent:a>0?100*(a-b)/a:null}:null;
 }
 return {task:before.task,metrics,note:'Observed workflow metrics only; not billed credit savings.'};
}
if(require.main===module)console.log(JSON.stringify(score(...process.argv.slice(2,4).map(p=>JSON.parse(fs.readFileSync(p,'utf8'))))));
module.exports={score};
