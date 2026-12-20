import {createWorker} from '../worker/starter.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const data={"capturedAt":"2026-12-19T23:35:32.573Z","shard":"shard3","heartbeat":{"tick":84974068,"phase":"complete","consecutiveFailures":0},"telemetryErrorCount":0,"rooms":[{"room":"W19N23","layoutTick":84974043,"latestSampleTick":84974043,"spawnEnergyAvailable":800,"spawnEnergyCapacity":800,"economicState":"surplus","regional":{"observed":0,"risky":0,"frontier":0},"towers":1,"towerSites":[],"roads":67}]};
const url='https://chatgpt-starter-mcp.squishyaj.workers.dev/mcp';
const rpc=(app,method,params,id=1)=>app.fetch(new Request(url,{method:'POST',
 headers:{'content-type':'application/json','Authorization':'not-forwarded'},
 body:JSON.stringify({jsonrpc:'2.0',id,method,params})}));
test('MCP handshake, list, five reads and bounded projection',async()=>{
 let count=0;
 const app=createWorker(async (path,init)=>{
  count++;
  assert.equal(path,'https://raw.githubusercontent.com/MrDruBeard/Screeps-Game/telemetry-data/latest-digest.json');
  assert.deepEqual(init.headers,{Accept:'application/json','User-Agent':'SquishyAJ-Screeps-Bridge'});
  assert.equal(init.redirect,'manual');
  return Response.json({...data,capturedAt:new Date(Date.now()-3600000).toISOString(),privateField:'never-forward'});
 });
 assert.equal((await (await rpc(app,'initialize',{protocolVersion:'2025-06-18'})).json()).result.protocolVersion,'2025-06-18');
 const list=(await (await rpc(app,'tools/list')).json()).result.tools;
 assert.equal(list.length,5);
 for(const t of list){
  assert(t.annotations.readOnlyHint);
  const r=await (await rpc(app,'tools/call',{name:t.name,arguments:{}})).json();
  const value=JSON.parse(r.result.content[0].text);
  assert.equal(value.tick,data.heartbeat.tick);
  assert(value.stale && value.warning);
  assert(!JSON.stringify(value).includes('never-forward'));
  if(t.name==='screeps_room') assert.equal(value.value.roads,67);
 }
 assert.equal(count,1);
});
test('no arbitrary reads, writes, malformed requests or notification side effects',async()=>{
 let count=0;
 const app=createWorker(()=>{count++;throw Error('unavailable');});
 for(const params of [{name:'console'},{name:'constructor'},{name:'screeps_room',arguments:{url:'other'}}])
  assert.equal((await (await rpc(app,'tools/call',params)).json()).error.code,-32602);
 assert.equal((await rpc(app,'tools/list',{big:'a'.repeat(8192)})).status,400);
 assert.equal((await app.fetch(new Request(url))).status,405);
 assert.equal((await app.fetch(new Request(url,{method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})}))).status,202);
 assert.equal(count,0);
});
test('upstream errors, oversized data and invalid digests never return healthy status',async()=>{
 for(const body of ['invalid',' '.repeat(65537)+JSON.stringify(data),JSON.stringify({...data,shard:'shard1'})]){
  const app=createWorker(async()=>new Response(body));
  assert.equal((await (await rpc(app,'tools/call',{name:'screeps_health'})).json()).result.isError,true);
  assert.equal((await app.fetch(new Request(new URL('/',url)))).status,503);
 }
});

test('never follow GitHub redirects',async()=>{
 const app=createWorker(async()=>new Response(null,{status:302,headers:{Location:'https://example.invalid'}}));
 const r=await app.fetch(new Request(new URL('/',url)));
 assert.equal(r.status,503);
 assert.equal((await r.json()).stage,'github-302');
});
