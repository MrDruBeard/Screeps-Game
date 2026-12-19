'use strict';
const {preflight}=require('./ai-preflight');
function checkpoint(p,next,blockers){
 if(!next||!blockers)throw Error('Explicit next action and blockers required');
 return {head:p.head,branch:p.branch,remoteMain:p.remoteMain,dirty:p.dirty,openPRs:p.openPRs,telemetryTick:p.digest?.heartbeat?.tick??null,next,blockers,note:'Draft only. Verify approvals, validation and deployment separately; never overwrite STATUS automatically.'};
}
if(require.main===module)console.log(JSON.stringify(checkpoint(preflight(),process.argv[2],process.argv[3])));
module.exports={checkpoint};
