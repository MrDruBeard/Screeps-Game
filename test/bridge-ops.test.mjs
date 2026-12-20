import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorker} from '../worker/starter.mjs';
import ops from '../scripts/bridge-ops.js';
const heartbeat={tick:100,phase:'complete',consecutiveFailures:0};
const room={room:'W19N23',spawnEnergyAvailable:400,spawnEnergyCapacity:800,latestSampleTick:90,
  towers:1,roads:4,economicState:'emergency recovery',performance:{latest:{cpuUsed:21,cpuLimit:20,cpuBucket:500}},
  controller:{level:3,progress:100}};
const snapshot={shard:'shard3',capturedAt:'2026-01-01T00:00:00.000Z',runtimeHeartbeat:heartbeat,rooms:[room]};
test('public MCP probe checks discovery and only calls health',async()=>{
  const worker=createWorker(async()=>Response.json({...snapshot,heartbeat,telemetryErrorCount:0}));
  const calls=[];
  const send=async(url,init)=>{
    assert.equal(init.redirect,'error');
    const body=JSON.parse(init.body);
    calls.push(body.params.name??body.method);
    return worker.fetch(new Request(url,init));
  };
  assert.equal((await ops.probe(send)).tick,100);
  assert.deepEqual(calls,['initialize','notifications/initialized','tools/list','screeps_health']);
  await assert.rejects(ops.probe(async()=>new Response(null,{status:302})));
});
test('repeated pressure requires advancing evidence',()=>{
  const old=structuredClone(snapshot);
  old.capturedAt='2025-12-31T23:55:00.000Z';
  old.runtimeHeartbeat.tick=80;
  old.rooms[0].latestSampleTick=70;
  old.rooms[0].performance.latest.cpuBucket=600;
  assert.deepEqual(ops.diagnose('compare',snapshot,old).findings,['repeated emergency recovery','CPU pressure']);
  old.rooms[0].performance.latest.cpuBucket=490;
  old.rooms[0].economicState='surplus';
  assert.deepEqual(ops.diagnose('compare',snapshot,old).findings,[]);
  assert.throws(()=>ops.diagnose('compare',snapshot,snapshot));
});
test('commands reject writes, arbitrary endpoints and extra arguments',async()=>{
  for(const args of [['console','x'],['mcp-check','url'],['health','a','b'],['constructor','x']])
    await assert.rejects(ops.run(args));
  assert.throws(()=>ops.diagnose('spawn',snapshot));
  assert.throws(()=>ops.diagnose('health',{...snapshot,shard:'shard0'}));
});
test('perimeter is a preview with no batch or modifications',()=>{
  const s=structuredClone(snapshot);
  s.rooms[0].layout={tick:90,terrainMap:'0'.repeat(2500),controller:{x:24,y:26},
    structures:[{x:25,y:25,type:'spawn'}],sources:[{x:20,y:25}],creeps:[{x:26,y:25}],sites:[],minerals:[]};
  const copy=structuredClone(s);
  const output=ops.diagnose('perimeter-preview',s);
  assert.equal(output.previewOnly,true);
  assert.equal(output.status,'proposal');
  assert.ok(!('batch' in output));
  assert.deepEqual(s,copy);
});
