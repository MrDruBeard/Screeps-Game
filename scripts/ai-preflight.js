'use strict';
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
function command(cmd,args){const r=spawnSync(cmd,args,{encoding:'utf8',timeout:15000,maxBuffer:1024*1024});return r.status===0?r.stdout.trim():null;}
function preflight(run=command,read=p=>fs.readFileSync(p,'utf8')){
 const parse=(s)=>{try{return JSON.parse(s)}catch{return null}};
 return {head:run('git',['rev-parse','HEAD']),branch:run('git',['branch','--show-current']),dirty:run('git',['status','--porcelain']),remoteMain:run('git',['ls-remote','origin','refs/heads/main'])?.split(/\s+/)[0]||null,openPRs:parse(run('gh',['pr','list','--limit','20','--json','number,title,headRefName,statusCheckRollup'])),status:read('STATUS.md'),digest:parse(run('gh',['api','repos/MrDruBeard/Screeps-Game/contents/latest-digest.json?ref=telemetry-data','-H','Accept: application/vnd.github.raw+json']))};
}
if(require.main===module)console.log(JSON.stringify(preflight()));
module.exports={preflight};
