'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {boundedDigest} = require('../scripts/bounded-digest');

const response = (chunks, headers = {}) => ({status: 200, redirected: false, headers: new Headers(headers), body: new ReadableStream({start(c) { for (const chunk of chunks) c.enqueue(chunk); c.close(); }})});
const bytes = value => new TextEncoder().encode(value); const read = value => boundedDigest(async () => value)();

test('decodes split UTF-8 and accepts exact byte limit', async () => {
  const b = bytes('A\u20acZ'); assert.equal(await read(response([b.slice(0, 2), b.slice(2)])), 'A\u20acZ');
  const exact = 'x'.repeat(65536); assert.equal(await read(response([bytes(exact)], {'content-length': '65536'})), exact);
});

test('rejects unapproved response shapes and lengths', async () => {
  assert.throws(() => boundedDigest(null), /response source/); await assert.rejects(read(null), /unavailable/);
  for (const overrides of [{status: 404}, {redirected: true}, {body: null}, {headers: null}]) await assert.rejects(read({...response([]), ...overrides}), /unavailable/);
  for (const length of ['-1', '01', '1e3', '65537', '9007199254740992']) await assert.rejects(read(response([], {'content-length': length})), /length/);
});

test('bounds streamed bytes and rejects malformed data', async () => {
  await assert.rejects(read(response([new Uint8Array(65536), new Uint8Array(1)], {'content-length': '1'})), /too large/);
  await assert.rejects(read(response([new Uint8Array([0xc3])]))); await assert.rejects(read(response(['bad'])), /invalid digest body/);
});

test('abort propagates and cancels a pending stream', async () => {
  const controller = new AbortController(); let cancelled = false, ready; const started = new Promise(resolve => { ready = resolve; });
  const stream = new ReadableStream({cancel() { cancelled = true; }}); const body = {getReader() { const r = stream.getReader(); ready(); return r; }};
  const pending = boundedDigest(async signal => { assert.equal(signal, controller.signal); return {status: 200, redirected: false, headers: new Headers(), body}; })(controller.signal);
  await started; controller.abort(); await assert.rejects(pending, /aborted/); assert.equal(cancelled, true); assert.equal(stream.locked, false);
});

test('pre-abort never calls source', async () => { const c = new AbortController(); c.abort(); let called = false; await assert.rejects(boundedDigest(() => { called = true; })(c.signal), /aborted/); assert.equal(called, false); });

test('bounded source feeds bridge projection without network', async () => {
  const {bridge} = require('../scripts/bridge-core'); const now = Date.parse('2026-01-01T00:00:00.000Z');
  const raw = JSON.stringify({capturedAt: new Date(now).toISOString(), shard: 'shard3', rooms: [], heartbeat: {tick: 123, consecutiveFailures: 0, phase: 'complete'}, telemetryErrorCount: 0});
  const query = bridge({backup: boundedDigest(async () => response([bytes(raw)])), clock: () => now}); const result = await query({kind: 'health'});
  assert.equal(result.tick, 123); assert.equal(result.source, 'github'); assert.equal(result.value.complete, true);
  const bad = bridge({backup: boundedDigest(async () => response([bytes('{')])), clock: () => now}); await assert.rejects(bad({kind: 'health'}), /telemetry unavailable/);
});

test('rejections do not wait for stalled cancellation', {timeout: 1000}, async () => {
  let cancels = 0;
  const cancel = () => { cancels++; return new Promise(() => {}); };
  const stalled = () => new ReadableStream({cancel});
  await assert.rejects(read({...response([]), status: 500, body: stalled()}), /unavailable/);
  await assert.rejects(read({...response([], {'content-length': '65537'}), body: stalled()}), /length/);
  const body = new ReadableStream({start(c) { c.enqueue(new Uint8Array(65537)); }, cancel});
  await assert.rejects(read({...response([]), body}), /too large/);
  assert.equal(cancels, 3);
});
