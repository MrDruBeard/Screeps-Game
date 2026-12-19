import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/private-report.mjs';

const fixture = {"capturedAt":"2026-12-19T23:05:53.887Z","shard":"shard3","heartbeat":{"tick":84973622,"phase":"complete","consecutiveFailures":0},"telemetryErrorCount":0,"rooms":[{"room":"W19N23","layoutTick":84973543,"latestSampleTick":84973543,"spawnEnergyAvailable":800,"spawnEnergyCapacity":800,"economicState":"surplus","regional":{"observed":0,"risky":0,"frontier":0},"towers":1,"towerSites":[],"roads":67}]};
const call = (env,method='GET',token='fixture') => worker.fetch(new Request(
  'https://bridge.internal/v1/report/W19N23',{method,headers:{'Cf-Access-Jwt-Assertion':token}}),env);
function setup(body) {
  let grants=0, reads=0;
  const env = {
    GATEWAY:{fetch:async()=>{grants++;return new Response(null,{status:204});}},
    DIGEST_SOURCE:{fetch:async()=>{reads++;return new Response(body);}}
  };
  return {env,counts:()=>[grants,reads]};
}
test('authorize every report including cache hits, reject failed gateway',async()=>{
  const {env,counts}=setup(JSON.stringify({...fixture,capturedAt:new Date().toISOString()}));
  assert.equal((await call(env,'POST')).status,405);
  assert.equal((await call(env,'GET','')).status,403);
  assert.deepEqual(counts(),[0,0]);
  const response=await call(env);
  assert.equal(response.status,200);
  const report=await response.json();
  assert.equal(report.value.roads,67);
  assert.deepEqual(report.advice,[]);
  assert.equal((await call(env)).status,200);
  assert.deepEqual(counts(),[2,1]);
  env.GATEWAY.fetch=async()=>{throw Error('private');};
  assert.equal((await call(env)).status,403);
  env.GATEWAY.fetch=async()=>new Response(null,{status:403});
  assert.equal((await call(env)).status,403);
});
test('stale and unhealthy reports give both recommendations',async()=>{
  const {env}=setup(JSON.stringify({...fixture,capturedAt:new Date(0).toISOString(),telemetryErrorCount:1}));
  assert.equal((await (await call(env)).json()).advice.length,2);
});
test('oversized and invalid digests are unavailable',async()=>{
  for(const body of [' '.repeat(65537)+JSON.stringify(fixture),'invalid']){
    assert.equal((await call(setup(body).env)).status,503);
  }
});

test('private Command Centre page labels old evidence and blocks unauthenticated reads', async()=>{
  const {env}=setup(JSON.stringify({...fixture,capturedAt:new Date(0).toISOString()}));
  const url='https://bridge.internal/report';
  assert.equal((await worker.fetch(new Request(url),env)).status,403);
  const res=await worker.fetch(new Request(url,{headers:{'Cf-Access-Jwt-Assertion':'fixture'}}),env);
  assert.match(res.headers.get('cache-control'),/no-store/);
  const html=await res.text();
  assert.match(html,/Outdated backup/);
  assert.match(html,/800 \/ 800/);
  assert.doesNotMatch(html,/fixture/);
});

test('only the fixed public digest is requested without user credentials',async()=>{
  const {env}=setup('');
  env.DIGEST_SOURCE.fetch=async(url,init)=>{
    assert.equal(url,'https://raw.githubusercontent.com/MrDruBeard/Screeps-Game/telemetry-data/latest-digest.json');
    assert.equal(init.redirect,'error');
    assert.deepEqual(init.headers,{Accept:'application/json'});
    return new Response(JSON.stringify({...fixture,capturedAt:new Date().toISOString()}));
  };
  assert.equal((await call(env)).status,200);
});
