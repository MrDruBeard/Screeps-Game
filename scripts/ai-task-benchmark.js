'use strict';
const fs=require('node:fs'),path=require('node:path');
const {index}=require('./ai-code-index'),{extract}=require('./ai-function-extract');
function measure(root='.'){
 const entries=index(root),cases=[];
 for(const m of entries){const source=fs.readFileSync(path.join(root,m.file),'utf8');const name=m.functions[0];if(!name)continue;
 const start=process.hrtime.bigint(),matches=extract(source,name);const elapsedMs=Number(process.hrtime.bigint()-start)/1e6;
 if(matches.length!==1)continue;
 const before=Buffer.byteLength(source),after=Buffer.byteLength(JSON.stringify(matches));
 cases.push({file:m.file,name,before,after,elapsedMs});
 }
 const before=cases.reduce((s,c)=>s+c.before,0),after=cases.reduce((s,c)=>s+c.after,0);
 return {cases,before,after,reductionPercent:before?100*(1-after/before):null,note:'Equivalent function retrieval payloads only; excludes index lookup, connector overhead and AI billing.'};
}
if(require.main===module)console.log(JSON.stringify(measure()));
module.exports={measure};
