'use strict';
// Only aggregate digest fields cross this boundary. No API tokens or Memory.
const {execFileSync} = require('node:child_process');
const kinds = ['health','room','economy','defense','errors','freshness'];
const count = n => {
  if (!Number.isSafeInteger(n) || n < 0) throw Error('invalid count');
  return n;
};
function project(raw, now) {
  if (typeof raw !== 'string' || Buffer.byteLength(raw) > 65536) throw Error('size');
  const d = JSON.parse(raw), stamp = Date.parse(d.capturedAt);
  if (!Number.isFinite(stamp) || new Date(stamp).toISOString() !== d.capturedAt ||
      stamp > now || d.shard !== 'shard3' || !Array.isArray(d.rooms) || d.rooms.length > 64)
    throw Error('invalid capture');
  const rooms = new Map();
  for (const r of d.rooms) {
    if (typeof r.room !== 'string' || !/^[WE]\d{1,3}[NS]\d{1,3}$/.test(r.room) ||
        rooms.has(r.room) || !['surplus','balanced growth','constrained','emergency recovery','setup/transition','unknown'].includes(r.economicState))
      throw Error('invalid room');
    const energy = count(r.spawnEnergyAvailable), capacity = count(r.spawnEnergyCapacity);
    if (energy > capacity) throw Error('invalid energy');
    rooms.set(r.room, {economy:{energy,capacity,state:r.economicState},
      defense:{towers:count(r.towers)},roads:count(r.roads),sampleTick:count(r.latestSampleTick)});
  }
  const failures = count(d.heartbeat.consecutiveFailures), errors = count(d.telemetryErrorCount);
  return {stamp,rooms,tick:count(d.heartbeat.tick),failures,errors,complete:d.heartbeat.phase === 'complete'};
}
function archive(sha) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('full archive SHA required');
  return () => execFileSync('git',['show',sha+':latest-digest.json'],
    {encoding:'utf8',maxBuffer:65536,timeout:5000,stdio:['ignore','pipe','pipe']});
}
// Transport seam for a separately approved read-only collector. No live URL or credentials.
function collector(readDigest) {
  return async signal => {
    const response = await readDigest(signal);
    if (response.status === 429) {
      const retry = response.headers.get('retry-after');
      const until = /^\d+$/.test(retry) ? Date.now()+Number(retry)*1000 : Date.parse(retry);
      throw Object.assign(Error('limited'),{until});
    }
    if (response.status !== 200) throw Error('unavailable');
    return response.digest;
  };
}
function bridge({backup,primary,clock=Date.now}) {
  let cache, pending, retryAt = 0;
  async function load() {
    for (const [source,read] of [['collector',primary],['github',backup]]) {
      if (!read || (source === 'collector' && clock() < retryAt)) continue;
      const timeout = new AbortController();
      let timer;
      try {
        const raw = await Promise.race([read(timeout.signal),new Promise((_,reject)=>{
          timer = setTimeout(()=>{timeout.abort(); reject(Error('timeout'));},5000);
        })]);
        const data = project(raw,clock());
        if (source === 'collector' && clock()-data.stamp > 1800000) throw Error('stale');
        return {data,source,expires:clock()+120000};
      } catch (e) {
        if (source === 'collector') retryAt = Math.max(clock()+120000,Number.isFinite(e?.until)?e.until:0);
      } finally { clearTimeout(timer); }
    }
    return {expires:clock()+120000};
  }
  return async function query(input) {
    if (!input || !kinds.includes(input.kind) || Object.keys(input).some(k=>!['kind','room'].includes(k)))
      throw Error('invalid query');
    const scoped = ['room','economy','defense'].includes(input.kind);
    if (scoped ? typeof input.room !== 'string' || !/^[WE]\d{1,3}[NS]\d{1,3}$/.test(input.room) : input.room !== undefined)
      throw Error('invalid scope');
    if (!cache || clock() >= cache.expires) {
      pending ??= load().then(result=>cache=result).finally(()=>{pending=undefined;});
      await pending;
    }
    const {data:d,source} = cache;
    if (!d || d.stamp > clock()) throw Error('telemetry unavailable');
    const ageMs = clock()-d.stamp;
    const meta = {source,shard:'shard3',capturedAt:new Date(d.stamp).toISOString(),tick:d.tick,
      ageMs,stale:ageMs>1800000,fallback:Boolean(primary && source==='github')};
    const room = d.rooms.get(input.room);
    if (scoped && !room) throw Error('unknown room');
    const issues = {failures:d.failures,errors:d.errors,complete:d.complete};
    if (d.errors || d.failures || !d.complete)
      issues.proposal = 'Review heartbeat and collector logs, reproduce with a sanitized fixture and propose a tested PR.';
    const value = scoped ? (input.kind==='room'?room:room[input.kind]) :
      input.kind==='freshness'?{}:issues;
    return {...meta,kind:input.kind,...(scoped?{room:input.room}:{}),value:structuredClone(value)};
  };
}
// Host supplies verified identity, per-call scope and private audit sink. No listener.
function mcpTool(query,authorize,audit) {
  return async (input,context) => {
    const allowed = await authorize(context,'telemetry:read') === true;
    await audit({tool:'telemetry_read',allowed,kind:kinds.includes(input?.kind)?input.kind:'invalid'});
    if (!allowed) throw Error('forbidden');
    return {content:[{type:'text',text:JSON.stringify(await query(input))}]};
  };
}
module.exports = {archive,bridge,collector,mcpTool};
if (require.main === module) {
  const [sha,kind,room,...extra] = process.argv.slice(2);
  Promise.resolve().then(()=>{
    if (extra.length) throw Error('unexpected arguments');
    return bridge({backup:archive(sha)})({kind,room});
  }).then(x=>console.log(JSON.stringify(x))).catch(()=>{console.error('Query unavailable');process.exitCode=1;});
}
