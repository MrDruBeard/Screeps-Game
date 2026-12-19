'use strict';
const fs=require('node:fs'),path=require('node:path');
const {index}=require('./ai-code-index');
function freshness({head,indexSha,sourceTrees,indexTrees,capturedAt,now=Date.now(),maxAgeMs=45*60000}){
 const age=now-Date.parse(capturedAt);
 return {indexCurrent:sourceTrees&&indexTrees?sourceTrees.trim().split(/\s+/).length===3&&sourceTrees.trim()===indexTrees.trim():!!head&&head===indexSha?.trim(),telemetryCurrent:Number.isFinite(age)&&age>=0&&age<=maxAgeMs,ageMs:Number.isFinite(age)?age:null};
}
function excerpt(file,start,end,root='.'){
 if(!/^src\/[\w.-]+\.js$/.test(file)||!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end-start>=250)throw Error('Require source file and bounded line range');
 const lines=fs.readFileSync(path.join(root,file),'utf8').split('\n');
 if(end>lines.length)throw Error('Range exceeds source');
 return lines.slice(start-1,end).map((line,i)=>({line:start+i,text:line}));
}
function locate(name,root='.'){
 if(!/^\w+$/.test(name))throw Error('Function name required');
 return index(root).filter(m=>m.functions.includes(name)).flatMap(m=>fs.readFileSync(path.join(root,m.file),'utf8').split('\n').flatMap((line,i)=>new RegExp('^\\s*(?:async\\s+)?function\\s+'+name+'\\s*\\(').test(line)?[{file:m.file,line:i+1}]:[]));
}
function selectTests(changed,entries=index()){
 const modules=new Set(changed.filter(p=>p.startsWith('src/')));
 let added=true;
 while(added){added=false;for(const m of entries){if(!modules.has(m.file)&&m.requires.some(r=>r.startsWith('./')&&modules.has('src/'+r.slice(2).replace(/\.js$/,'')+'.js'))){modules.add(m.file);added=true;}}}
 return {candidateTests:[...new Set([...changed.filter(p=>/^tests\/.*\.js$/.test(p)),...entries.filter(m=>modules.has(m.file)).flatMap(m=>m.candidateTests)])].sort(),fullValidationRequired:true};
}
function nextTask(tasks,gameplayPaused=true){
 return tasks.filter(t=>t.state==='ready'&&t.approved===true&&(!gameplayPaused||t.category==='efficiency')).sort((a,b)=>a.priority-b.priority||a.id.localeCompare(b.id))[0]||null;
}
function audit(root='.'){
 const read=p=>fs.readFileSync(path.join(root,p),'utf8');
 const a=read('AGENTS.md'),s=read('STATUS.md'),d=read('docs/DECISIONS.md');
 return {startupChars:a.length+s.length,withinBudget:a.length+s.length<=6000,checkpointWithinBudget:s.length<=2000,hasNext:/Next:/i.test(s),pauseRecorded:/gameplay(?: development and uploads)? paused/i.test(s),decisionRecordPresent:d.length>0,singleRepository:/only Screeps-Game/i.test(a)&&/sole active repository/i.test(s),liveOperationRecorded:/keep live operation and backups running/i.test(a)&&/backups should continue/i.test(s),note:'Structural checks only; human review required for semantic conflicts.'};
}
function benchmark(root='.'){
 const start=process.hrtime.bigint(),entries=index(root),indexBytes=Buffer.byteLength(JSON.stringify(entries)+'\n');
 const sourceBytes=entries.reduce((n,m)=>n+fs.statSync(path.join(root,m.file)).size,0);
 return {modules:entries.length,sourceBytes,indexBytes,indexGenerationMs:Number(process.hrtime.bigint()-start)/1e6,reductionPercent:100*(1-indexBytes/sourceBytes),note:'Local index benchmark, not end-to-end AI billing.'};
}
if(require.main===module){const [mode,...args]=process.argv.slice(2);const actions={benchmark:()=>benchmark(),audit:()=>audit(),freshness:()=>freshness(JSON.parse(fs.readFileSync(args[0],'utf8'))),locate:()=>locate(args[0]),excerpt:()=>excerpt(args[0],Number(args[1]),Number(args[2])),tests:()=>selectTests(args),next:()=>nextTask(JSON.parse(fs.readFileSync(args[0],'utf8')))};if(!actions[mode])throw Error('Unknown mode');console.log(JSON.stringify(actions[mode]()));}
module.exports={freshness,excerpt,locate,selectTests,nextTask,audit,benchmark};
