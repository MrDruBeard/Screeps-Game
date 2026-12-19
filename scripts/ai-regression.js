'use strict';
const fs=require('node:fs');
function compare(before,after){
 if(before.shard!==after.shard||!before.shard||!Number.isFinite(before.heartbeat?.tick)||!Number.isFinite(after.heartbeat?.tick)||after.heartbeat.tick<=before.heartbeat.tick)throw Error('Comparable shard and advancing ticks required');
 const delta=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)?b-a:null;
 return {from:before.heartbeat.tick,to:after.heartbeat.tick,consecutiveFailuresDelta:delta(before.heartbeat.consecutiveFailures,after.heartbeat.consecutiveFailures),rooms:(after.rooms||[]).map(r=>{const p=(before.rooms||[]).find(x=>x.room===r.room);return {room:r.room,comparable:!!p&&Number.isFinite(p.layoutTick)&&r.layoutTick>p.layoutTick,roadsDelta:delta(p?.roads,r.roads),towersDelta:delta(p?.towers,r.towers),capacityDelta:delta(p?.spawnEnergyCapacity,r.spawnEnergyCapacity),energyDelta:delta(p?.spawnEnergyAvailable,r.spawnEnergyAvailable)};}),note:'Snapshot differences only; not causal or sustained throughput evidence.'};
}
if(require.main===module){const [a,b]=process.argv.slice(2);console.log(JSON.stringify(compare(...[a,b].map(p=>JSON.parse(fs.readFileSync(p,'utf8'))))));}
module.exports={compare};
