'use strict';
const {boundedDigest} = require('./bounded-digest');
const {plan} = require('./perimeter');
const endpoint = 'https://chatgpt-starter-mcp.squishyaj.workers.dev/mcp';
const names = ['health','room','economy','defense','freshness'].map(k=>'screeps_'+k);
const room = 'W19N23';
function check(ok) { if (!ok) throw Error('unverified input'); }

// Fixed public server only. Never accept an arbitrary tool or forward credentials.
async function probe(request=fetch) {
  const signal = AbortSignal.timeout(15000);
  const version = '2025-06-18';
  let sequence = 0;
  async function rpc(method,params,notification=false) {
    const id = notification ? undefined : ++sequence;
    const res = await request(endpoint,{method:'POST',signal,redirect:'error',
      headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',
        'MCP-Protocol-Version':version},body:JSON.stringify({jsonrpc:'2.0',id,method,params})});
    if (notification) { check(res.status===202); return; }
    const message = JSON.parse(await boundedDigest(async()=>res)(signal));
    check(message.id===id && message.jsonrpc==='2.0' && !message.error && message.result && !message.result.isError);
    return message.result;
  }
  const init = await rpc('initialize',{protocolVersion:version,capabilities:{},
    clientInfo:{name:'screeps-read-check',version:'1'}});
  check(init.protocolVersion===version && init.serverInfo.name==='screeps-public-digest');
  await rpc('notifications/initialized',{},true);
  const {tools,nextCursor} = await rpc('tools/list',{});
  check(!nextCursor && tools.length===names.length && names.every(name=>tools.some(t=>
    t.name===name && t.annotations?.readOnlyHint===true && t.annotations.destructiveHint===false)));
  const health = JSON.parse((await rpc('tools/call',{name:names[0],arguments:{}})).content[0].text);
  check(health.shard==='shard3' && health.kind==='health' && Number.isSafeInteger(health.tick) &&
    typeof health.value.complete==='boolean' && typeof health.stale==='boolean');
  return {transport:'MCP',tools:names,tick:health.tick,stale:health.stale,complete:health.value.complete};
}

function inspect(snapshot) {
  const {runtimeHeartbeat:h,capturedAt,rooms,shard} = snapshot;
  check(shard==='shard3' && h.phase==='complete' && Number.isSafeInteger(h.tick) &&
    new Date(capturedAt).toISOString()===capturedAt && Array.isArray(rooms));
  const matches=rooms.filter(r=>r.room===room);
  check(matches.length===1);
  const r=matches[0], cpu=r.performance?.latest, c=r.controller;
  const counts=[r.latestSampleTick,r.spawnEnergyAvailable,r.spawnEnergyCapacity,
    c.level,c.progress,cpu.cpuBucket,h.consecutiveFailures];
  check(counts.every(n=>Number.isSafeInteger(n)&&n>=0) && r.latestSampleTick<=h.tick &&
    r.spawnEnergyAvailable<=r.spawnEnergyCapacity && Number.isFinite(cpu.cpuUsed) &&
    cpu.cpuUsed>=0 && Number.isFinite(cpu.cpuLimit) && cpu.cpuLimit>0);
  return {room,capturedAt,tick:h.tick,sample:r.latestSampleTick,failures:h.consecutiveFailures,
    energy:r.spawnEnergyAvailable,capacity:r.spawnEnergyCapacity,emergency:r.economicState==='emergency recovery',
    cpu:cpu.cpuUsed,limit:cpu.cpuLimit,bucket:cpu.cpuBucket,level:c.level,progress:c.progress};
}

function diagnose(command,latest,previous) {
  const now=inspect(latest);
  if (command==='health') return now;
  if (command==='perimeter-preview') {
    const layout=latest.rooms.find(r=>r.room===room).layout;
    check(Number.isSafeInteger(layout.tick) && layout.tick<=now.tick);
    const p=plan(layout);
    return {previewOnly:true,tick:layout.tick,status:p.status,reason:p.reason,
      gates:p.stages?.[0],wallCount:p.stages?.[1].length};
  }
  check(command==='compare');
  const old=inspect(previous);
  check(old.capturedAt<now.capturedAt && old.tick<now.tick && old.sample<now.sample);
  const findings=[];
  if (old.emergency && now.emergency) findings.push('repeated emergency recovery');
  if (old.cpu>old.limit && now.cpu>now.limit && now.bucket<old.bucket) findings.push('CPU pressure');
  if (old.failures && now.failures) findings.push('repeated failures');
  return {from:old.tick,to:now.tick,findings,energyDelta:now.energy-old.energy,
    progressDelta:old.level===now.level?now.progress-old.progress:null};
}

async function run([command,...args]) {
  if (command==='mcp-check' && !args.length) return probe();
  check(Object.hasOwn({health:1,compare:2,'perimeter-preview':1},command) &&
    args.length===(command==='compare'?2:1));
  const fs=require('node:fs');
  return diagnose(command,...args.map(file=>{
    const stat=fs.statSync(file);
    check(stat.isFile() && stat.size<=8*1024*1024);
    return JSON.parse(fs.readFileSync(file,'utf8'));
  }));
}
if (require.main===module) run(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r))).catch(()=>{
  console.error('Diagnostic unavailable. Check command, endpoint or backup summary.');
  process.exitCode=1;
});
module.exports={probe,diagnose,run};
