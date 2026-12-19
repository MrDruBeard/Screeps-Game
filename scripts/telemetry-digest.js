'use strict';
const fs = require('node:fs');
function digest(s) {
  return {capturedAt:s.capturedAt, shard:s.shard, heartbeat:{tick:s.runtimeHeartbeat?.tick,phase:s.runtimeHeartbeat?.phase,consecutiveFailures:s.runtimeHeartbeat?.consecutiveFailures}, telemetryErrorCount:s.telemetryErrors?.length, rooms:(s.rooms||[]).map(r=>({room:r.room,layoutTick:r.layout?.tick,latestSampleTick:r.latestSampleTick,spawnEnergyAvailable:r.spawnEnergyAvailable,spawnEnergyCapacity:r.spawnEnergyCapacity,economicState:r.economicState,regional:r.regional?{observed:r.regional.observed,risky:r.regional.risky,frontier:r.regional.frontier}:undefined,towers:(r.layout?.structures||[]).filter(x=>x.type==='tower').length,towerSites:(r.layout?.sites||[]).filter(x=>x.type==='tower').map(x=>({progress:x.progress,total:x.progressTotal})),roads:(r.layout?.structures||[]).filter(x=>x.type==='road').length}))};
}
if(require.main===module){const input=fs.readFileSync(process.argv[2]||0,'utf8');process.stdout.write(JSON.stringify(digest(JSON.parse(input)))+'\n');}
module.exports={digest};
