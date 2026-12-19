'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const room='W19N23';
function fixture() {
  return {LOCAL_REPLAY:'enabled',AUTH:{fetch:async()=>new Response(null,{status:204})},
    DIGEST:JSON.stringify({capturedAt:'2026-01-01T00:00:00.000Z',shard:'shard3',
      heartbeat:{tick:100,phase:'complete',consecutiveFailures:0},telemetryErrorCount:0,
      rooms:[{room,roads:20,towers:1,spawnEnergyAvailable:100,spawnEnergyCapacity:200,
        economicState:'surplus',latestSampleTick:99,privateField:'REDACT'}]})};
}
async function call(env,route='health',method='GET',origin='http://localhost') {
  const worker=(await import('../worker/index.mjs')).default;
  return worker.fetch(new Request(origin+'/v1/'+route,{method}),env);
}
test('local-only and authorization checked even on cache hits',async()=>{
  const env=fixture();
  assert.equal((await call(env)).status,200);
  env.AUTH.fetch=async()=>new Response(null,{status:401});
  assert.equal((await call(env)).status,403);
  env.AUTH.fetch=async()=>{throw Error('unavailable');};
  assert.equal((await call(env)).status,403);
  assert.equal((await call({...fixture(),LOCAL_REPLAY:''})).status,403);
  assert.equal((await call(fixture(),'health','GET','https://example.org')).status,403);
  assert.equal((await call({})).status,403);
});
test('reject unbounded queries and commands',async()=>{
  for(const route of ['health?raw=true','room','health/W19N23','command','room/W1N2/extra'])
    assert.equal((await call(fixture(),route)).status,400);
  assert.equal((await call(fixture(),'health','POST')).status,405);
});
test('all six projections omit private fields and mark stale data',async()=>{
  const env=fixture();
  const old=JSON.parse(env.DIGEST);
  old.capturedAt=new Date(Date.now()-3600000).toISOString();
  env.DIGEST=JSON.stringify(old);
  for(const route of ['health','errors','freshness','room/'+room,'economy/'+room,'defense/'+room]) {
    const response=await call(env,route);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('cache-control'),'no-store');
    const data=await response.json();
    assert.ok(data.stale);
    assert.ok(!JSON.stringify(data).includes('REDACT'));
  }
});
test('bad digest fails closed without payload or cache reuse across bindings',async()=>{
  await call(fixture());
  for(const DIGEST of ['REDACT','x'.repeat(65537)]) {
    const response=await call({...fixture(),DIGEST});
    assert.equal(response.status,503);
    assert.deepEqual(await response.json(),{error:'telemetry unavailable'});
  }
});
