'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { waitForPostDeployHeartbeat } = require('../scripts/backup-telemetry');
const payload = (tick, phase = 'complete', consecutiveFailures = 0) => ({data: 'gz:' + zlib.gzipSync(JSON.stringify({runtimeHeartbeat:{tick,lastSuccess:tick,phase,consecutiveFailures}})).toString('base64')});
const sleep = async () => {};
test('post-deploy waits for strictly newer completed heartbeat', async () => {
  const rows = [payload(10), payload(11,'running'), payload(12,'complete',1), payload(13)];
  const result = await waitForPostDeployHeartbeat({readClock:async()=>10,readPayload:async()=>rows.shift(),sleep});
  assert.equal(result.status,'fresh-heartbeat');
  assert.equal(rows.length,0);
  assert.deepEqual(result.payload,payload(13));
});
test('post-deploy bounded fallback preserves ordinary backup path', async () => {
  let calls=0;
  const result=await waitForPostDeployHeartbeat({readClock:async()=>10,readPayload:async()=>{calls++;return payload(10);},sleep});
  assert.equal(calls,4);
  assert.equal(result.status,'heartbeat-unconfirmed');
  assert.equal(result.payload,undefined);
});
test('post-deploy unavailable clock or read never claims freshness', async () => {
  assert.equal((await waitForPostDeployHeartbeat({readClock:async()=>{throw Error();},sleep})).status,'clock-unavailable');
  assert.equal((await waitForPostDeployHeartbeat({readClock:async()=>10,readPayload:async()=>{throw Error();},sleep})).status,'read-unavailable');
});
