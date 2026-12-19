'use strict';
const fs=require('node:fs');
const {index}=require('./ai-code-index');
const topics={economy:['economy','spawner','workforce','upgradeBudget','hauler','miner'],infrastructure:['traffic','planner','builder'],exploration:['expedition','empire','defense'],telemetry:['reporter','diagnostics','activity']};
function context(topic,entries=index()){
 if(!Object.hasOwn(topics,topic))throw Error('Unknown topic: '+topic);
 const modules=entries.filter(e=>topics[topic].some(k=>e.file.toLowerCase().includes(k.toLowerCase())));
 return {topic,modules,tests:[...new Set(modules.flatMap(m=>m.candidateTests||[]))],requiredRecords:['AGENTS.md','STATUS.md','docs/DECISIONS.md'],note:'Candidate context only; verify dependencies and approvals before edits.'};
}
if(require.main===module)console.log(JSON.stringify(context(process.argv[2],process.argv[3]?JSON.parse(fs.readFileSync(process.argv[3],'utf8')):undefined)));
module.exports={context};
