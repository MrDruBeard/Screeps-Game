'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const {bridge,archive,collector,mcpTool} = require('../scripts/read-bridge');
const now = Date.now(), room = 'W19N23', health = {kind:'health'};
const digest = (changes={}) => JSON.stringify({capturedAt:new Date(now).toISOString(),shard:'shard3',
  heartbeat:{phase:'complete',tick:22,consecutiveFailures:0},telemetryErrorCount:0,
  rooms:[{room,roads:2,towers:1,economicState:'balanced growth',spawnEnergyAvailable:100,
    spawnEnergyCapacity:300,latestSampleTick:21,secret:'REDACT'}],...changes});
test('bounded room projection, cache isolation and coalescing',async()=>{
  let calls=0,t=now;
  const q=bridge({clock:()=>t,backup:async()=>{calls++;return digest();}});
  const [a,b]=await Promise.all(['room','economy'].map(kind=>q({kind,room})));
  assert.equal(calls,1);
  assert.deepEqual(a.value.economy,b.value);
  assert.ok(!JSON.stringify(a).includes('REDACT'));
  a.value.defense.towers=42;
  assert.deepEqual((await q({kind:'defense',room})).value,{towers:1});
  t+=120000;
  await q(health);
  assert.equal(calls,2);
  t+=1800001;
  assert.ok((await q({kind:'freshness'})).stale);
});
test('reject invalid queries and references before reading',async()=>{
  let calls=0;
  const q=bridge({backup:()=>{calls++;}});
  for(const input of [null,{kind:'console'},{kind:'room'}, {...health,room},{...health,command:'x'}])
    await assert.rejects(q(input),/invalid/);
  assert.equal(calls,0);
  assert.throws(()=>archive('HEAD'));
});
test('unknown room and invalid archives fail closed without echo',async()=>{
  await assert.rejects(bridge({backup:digest})({kind:'room',room:'W1N1'}),/unknown room/);
  for(const raw of ['REDACT','x'.repeat(65537),digest({rooms:[{}]}),digest({shard:'shard0'}),
    digest({capturedAt:new Date(now+99999).toISOString()}),digest({telemetryErrorCount:'REDACT'})])
    await assert.rejects(bridge({clock:()=>now,backup:()=>raw})(health),/^Error: telemetry unavailable$/);
});
test('429 respects cooldown across refresh, failures generate proposals',async()=>{
  let calls=0,t=now;
  const primary=collector(async()=>{calls++;return {status:429,headers:{get:()=>'600'}};});
  const q=bridge({primary,clock:()=>t,backup:()=>digest({telemetryErrorCount:2})});
  assert.ok((await q(health)).fallback);
  t+=121000;
  assert.match((await q({kind:'errors'})).value.proposal,/tested PR/);
  assert.equal(calls,1);
});
test('collector success, malformed, stale and unavailable',async()=>{
  for(const [status,raw,expected] of [[200,digest(),'collector'],[200,'bad','github'],
    [200,digest({capturedAt:new Date(now-1800001).toISOString()}),'github'],[503,null,'github']]){
    const q=bridge({primary:collector(async()=>({status,digest:raw})),backup:()=>digest()});
    assert.equal((await q(health)).source,expected);
  }
});
test('MCP adapter denies by default and audits before read',async()=>{
  const events=[];
  const call=mcpTool(bridge({backup:()=>{events.push('read');return digest();}}),
    (ctx,scope)=>ctx===scope,e=>events.push(e.allowed));
  await assert.rejects(call(health,'unknown'),/forbidden/);
  assert.equal(JSON.parse((await call(health,'telemetry:read')).content[0].text).tick,22);
  assert.deepEqual(events,[false,true,'read']);
});

test('MCP audits authorization errors without reading',async()=>{
  for (const authorize of [
    ()=>{throw Error('secret detail');},
    async()=>{throw Error('secret detail');}
  ]) {
    const events=[];
    const call=mcpTool(()=>{events.push('read');},authorize,async e=>events.push(e));
    await assert.rejects(call({kind:'health'},{}),{message:'forbidden'});
    assert.deepEqual(events,[{tool:'telemetry_read',allowed:false,kind:'health'}]);
  }
});

test('MCP fails closed when audit fails',async()=>{
  for (const audit of [
    ()=>{throw Error('private sink detail');},
    async()=>{throw Error('private sink detail');}
  ]) {
    for (const allowed of [true,false]) {
      let read=false;
      const call=mcpTool(()=>{read=true;},()=>allowed,audit);
      await assert.rejects(call({kind:'health'},{}),{message:'audit unavailable'});
      assert.equal(read,false);
    }
  }
});
