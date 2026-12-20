'use strict';
const fs=require('node:fs'),path=require('node:path');
const {index,inspect,resolveLocal}=require('./ai-code-index');
function freshness({head,indexSha,sourceTrees,indexTrees,capturedAt,now=Date.now(),maxAgeMs=45*60000}){
 const age = now - Date.parse(capturedAt);
 const parts = value => typeof value === 'string' ? value.trim().split(/\s+/) : [];
 const local = parts(sourceTrees), archived = parts(indexTrees);
 const names = ['source', 'tests', 'generator'];
 const valid = values => values.length === 3 && values.every(v => /^[0-9a-f]+$/i.test(v));
 const comparable = valid(local) && valid(archived);
 const changed = comparable ? names.filter((name, i) => local[i] !== archived[i]) : null;
 // Missing fingerprints allow an exact commit fallback. Conflicting evidence wins.
 const exact = !!head && head === indexSha?.trim();
 const indexCurrent = comparable ? changed.length === 0 :
   !!(exact && (sourceTrees == null || indexTrees == null));
 const sourceCurrent = indexCurrent || (comparable && changed.length === 1 && changed[0] === 'tests');
 return {indexCurrent, sourceCurrent, changed,
   testCandidatesCurrent: indexCurrent,
   telemetryCurrent:Number.isFinite(age)&&age>=0&&age<=maxAgeMs,
   ageMs:Number.isFinite(age)?age:null};
}
function excerpt(file,start,end,root='.'){
 if(!/^src\/[\w.-]+\.js$/.test(file)||!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end-start>=250)throw Error('Require source file and bounded line range');
 const lines=fs.readFileSync(path.join(root,file),'utf8').split('\n');
 if(end>lines.length)throw Error('Range exceeds source');
 return lines.slice(start-1,end).map((line,i)=>({line:start+i,text:line}));
}
function locate(name,root='.'){
 if(!/^[$\w]+$/.test(name))throw Error('Function name required');
 return index(root).filter(m => m.functions.includes(name)).flatMap(({file}) =>
   inspect(fs.readFileSync(path.join(root,file),'utf8')).functions
     .filter(f => f.name === name).map(f => ({file, line:f.node.loc.start.line})));
}
function selectTests(changed,entries=index()){
 const files = new Set(entries.map(m => m.file));
 const reverse = new Map();
 for (const m of entries) {
   for (const request of m.requires) {
     const target = resolveLocal(m.file, request, files);
     if (!target) continue;
     if (!reverse.has(target)) reverse.set(target, []);
     reverse.get(target).push(m.file);
   }
 }
 const modules = new Set(changed.filter(file => files.has(file)));
 // Set iteration visits newly added dependents once, including in cycles.
 for (const file of modules) {
   for (const dependent of reverse.get(file) || []) modules.add(dependent);
 }
 return {candidateTests:[...new Set([...changed.filter(p=>/^tests\/.*\.js$/.test(p)),...entries.filter(m=>modules.has(m.file)).flatMap(m=>m.candidateTests)])].sort(),fullValidationRequired:true};
}
function nextTask(tasks,gameplayPaused=true){
 return tasks.filter(t=>t.state==='ready'&&t.approved===true&&(!gameplayPaused||t.category==='efficiency')).sort((a,b)=>a.priority-b.priority||a.id.localeCompare(b.id))[0]||null;
}
function audit(root='.'){
 const read=p=>fs.readFileSync(path.join(root,p),'utf8');
 const a=read('AGENTS.md'),s=read('STATUS.md'),d=read('docs/DECISIONS.md');
 return {startupChars:a.length+s.length,withinBudget:a.length+s.length<=6000,checkpointWithinBudget:s.length<=2000,hasNext:/Next:/i.test(s),pauseRecorded:/gameplay(?: development and uploads)? paused/i.test(s),gameplayResumed:/gameplay development resumed by explicit owner request/i.test(s),uploadApprovalRecorded:/live activation and uploads (?:remain approval-gated|are authorized)/i.test(s),decisionRecordPresent:d.length>0,singleRepository:/only Screeps-Game/i.test(a)&&/sole active repository/i.test(s),liveOperationRecorded:/keep live operation and backups running/i.test(a)&&/backups should continue/i.test(s),note:'Structural checks only; human review required for semantic conflicts.'};
}
function benchmark(root='.'){
 const start=process.hrtime.bigint(),entries=index(root),indexBytes=Buffer.byteLength(JSON.stringify(entries)+'\n');
 const sourceBytes=entries.reduce((n,m)=>n+fs.statSync(path.join(root,m.file)).size,0);
 return {modules:entries.length,sourceBytes,indexBytes,indexGenerationMs:Number(process.hrtime.bigint()-start)/1e6,reductionPercent:100*(1-indexBytes/sourceBytes),note:'Local index benchmark, not end-to-end AI billing.'};
}
if(require.main===module){const [mode,...args]=process.argv.slice(2);const actions={benchmark:()=>benchmark(),audit:()=>audit(),freshness:()=>freshness(JSON.parse(fs.readFileSync(args[0],'utf8'))),locate:()=>locate(args[0]),excerpt:()=>excerpt(args[0],Number(args[1]),Number(args[2])),tests:()=>selectTests(args),next:()=>nextTask(JSON.parse(fs.readFileSync(args[0],'utf8')))};if(!actions[mode])throw Error('Unknown mode');console.log(JSON.stringify(actions[mode]()));}
module.exports={freshness,excerpt,locate,selectTests,nextTask,audit,benchmark};
