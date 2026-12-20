'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {gzipSync} = require('node:zlib');
const {privateReader,summary,compare} = require('../scripts/private-insights');
const room = 'W19N23';
const sample = {tick:90,spawnEnergyAvailable:400,spawnEnergyCapacity:800};
const heartbeat = {tick:100,phase:'complete',consecutiveFailures:0};
const archive = {shard:'shard3',capturedAt:'2025-01-01T00:00:00.000Z',heartbeat,
  telemetryErrorCount:0,rooms:[{room,latestSampleTick:90,...sample,economicState:'surplus',roads:5,towers:1}]};
const backup = async () => JSON.stringify(archive);
const memory = {secret:'private-value',runtimeHeartbeat:heartbeat,rooms:{[room]:{
  economy:{samples:[sample]},economicPolicy:{state:'constrained'},
  layout:{tick:90,structures:[{type:'road'},{type:'tower'}]}}}};
const response = m => Response.json({data:'gz:'+gzipSync(JSON.stringify(m)).toString('base64')});

test('fixed read, coalescing and minimal output', async () => {
  let calls = 0;
  const reader = privateReader({token:'test-key',request:async (url,opts)=>{
    calls++;
    assert.equal(url,'https://screeps.com/api/user/memory?shard=shard3');
    assert.equal(opts.method,'GET');
    assert.equal(opts.headers['X-Token'],'test-key');
    assert.equal(opts.redirect,'error');
    return response(memory);
  }});
  const [result] = await Promise.all([summary(reader,room),summary(reader,room)]);
  assert.equal(calls,1);
  assert.equal(result.source,'collector');
  assert.equal(result.roads,1);
  assert.equal(result.sampleLagTicks,10);
  assert.deepEqual(result.flags,['energy pressure']);
  assert.doesNotMatch(JSON.stringify(result),/private-value|test-key/);
});

test('archive mode never requests game access', async () => {
  let calls = 0;
  const result = await summary(privateReader({backup,request:()=>calls++}),room);
  assert.equal(calls,0);
  assert.equal(result.stale,true);
  assert.equal(result.fallback,false);
});

test('failed or oversized reads select labelled backup', async () => {
  for (const request of [async()=>new Response(null,{status:403}),async()=>response({}),
    async()=>new Response('bad'),async()=>response({...memory,pad:'x'.repeat(4200000)}),
    async()=>new Response(new Uint8Array(4200000)),async()=>{throw Error('private-value');}]) {
    const result = await summary(privateReader({backup,token:'test-key',request}),room);
    assert.equal(result.source,'github');
    assert.equal(result.fallback,true);
    assert.doesNotMatch(JSON.stringify(result),/private-value/);
  }
});

test('retry-after outlasts cache', async () => {
  let calls = 0, now = Date.now();
  const reader = privateReader({backup,clock:()=>now,token:'test-key',request:async()=>{
    calls++;
    return new Response(null,{status:429,headers:{'retry-after':'600'}});
  }});
  await summary(reader,room);
  now += 130000;
  await summary(reader,room);
  assert.equal(calls,1);
});

test('ordered deltas reject repeats, reversals and incomplete evidence', async () => {
  const a = await summary(privateReader({backup}),room);
  const b = {...a,capturedAt:'2025-01-02T00:00:00.000Z',tick:200,sampleTick:190,
    roads:8,economy:{...a.economy,energy:300}};
  assert.equal(compare(a,b).roads,3);
  assert.equal(compare(a,b).energy,-100);
  for (const bad of [a,{...b,complete:false},{...b,room:'W1N1'},{...b,sampleTick:90}])
    assert.throws(()=>compare(a,bad));
  assert.throws(()=>compare(b,a));
});
