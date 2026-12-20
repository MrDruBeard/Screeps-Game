'use strict';
// Private Node process only. Never import into the public Worker.
const {gunzipSync} = require('node:zlib');
const {bridge, collector} = require('./bridge-core');
const {digest} = require('./telemetry-digest');

async function memoryDigest(response, now) {
  const limit = 4 * 1024 * 1024;
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > limit) throw Error('response too large');
    chunks.push(chunk);
  }
  const {data} = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (typeof data !== 'string' || !data.startsWith('gz:')) throw Error('invalid memory');
  const raw = gunzipSync(Buffer.from(data.slice(3),'base64'), {maxOutputLength:limit});
  const memory = JSON.parse(raw.toString('utf8'));
  const rooms = [];
  for (const [room, m] of Object.entries(memory.rooms || {})) {
    const sample = m?.economy?.samples?.at(-1);
    if (!sample) continue;
    if (rooms.length >= 64 || !Array.isArray(m.layout?.structures)) throw Error('invalid layout');
    rooms.push({room,latestSampleTick:sample.tick,spawnEnergyAvailable:sample.spawnEnergyAvailable,
      spawnEnergyCapacity:sample.spawnEnergyCapacity,economicState:m.economicPolicy?.state ?? 'unknown',
      layout:{tick:m.layout.tick,structures:m.layout.structures}});
  }
  if (!rooms.length) throw Error('missing samples');
  return JSON.stringify(digest({capturedAt:new Date(now).toISOString(),shard:'shard3',
    runtimeHeartbeat:memory.runtimeHeartbeat,telemetryErrors:memory.telemetryErrors?.slice(-12) ?? [],rooms}));
}

function privateReader({backup, token, request=fetch, clock=Date.now}) {
  const primary = token ? collector(async signal => {
    const response = await request('https://screeps.com/api/user/memory?shard=shard3',{
      method:'GET',redirect:'error',signal,headers:{'X-Token':token,Accept:'application/json'}
    });
    if (response.status !== 200 || response.redirected) {
      await response.body?.cancel();
      return {status:response.redirected ? 502 : response.status,headers:response.headers};
    }
    return {status:200,digest:await memoryDigest(response,clock())};
  }) : undefined;
  return bridge({backup,primary,clock});
}

async function summary(read, room) {
  const health = await read({kind:'health'});
  const current = await read({kind:'room',room});
  const {source,capturedAt,tick,stale,fallback,value} = current;
  if (health.tick !== tick || health.capturedAt !== capturedAt || health.source !== source ||
      value.sampleTick > tick) throw Error('inconsistent snapshots');
  const {complete,failures,errors} = health.value;
  const flags = [];
  if (stale) flags.push('old capture');
  if (fallback) flags.push('backup after live read failure');
  if (!complete || failures || errors) flags.push('check runtime');
  if (['constrained','emergency recovery'].includes(value.economy.state)) flags.push('energy pressure');
  return {room,source,capturedAt,tick,stale,fallback,complete,failures,errors,flags,
    sampleLagTicks:tick-value.sampleTick,...value};
}

function compare(before, after) {
  if (before.room !== after.room || !before.complete || !after.complete ||
      Date.parse(before.capturedAt) >= Date.parse(after.capturedAt) ||
      before.tick >= after.tick || before.sampleTick >= after.sampleTick)
    throw Error('need two ordered complete samples from the same room');
  return {from:before.capturedAt,to:after.capturedAt,ticks:after.tick-before.tick,
    energy:after.economy.energy-before.economy.energy,
    capacity:after.economy.capacity-before.economy.capacity,
    state:[before.economy.state,after.economy.state],
    roads:after.roads-before.roads,towers:after.defense.towers-before.defense.towers,
    failures:after.failures-before.failures,errors:after.errors-before.errors};
}

async function run(args) {
  const [mode,room,file,baseline] = args;
  if (!['archive','live'].includes(mode) || !file || args.length > 4) throw Error('usage');
  const token = mode === 'live' ? process.env.SCREEPS_READ_TOKEN : undefined;
  if (mode === 'live' && !token) throw Error('missing dedicated read token');
  const read = path => async () => {
    const fs = require('node:fs');
    if (fs.statSync(path).size > 65536) throw Error('digest too large');
    return fs.readFileSync(path,'utf8');
  };
  const current = await summary(privateReader({backup:read(file),token}),room);
  const delta = baseline ? compare(await summary(privateReader({backup:read(baseline)}),room),current) : undefined;
  console.log(JSON.stringify({current,delta}));
}
if (require.main === module) run(process.argv.slice(2)).catch(() => {
  console.error('Report unavailable. Check mode, read token, room and ordered digest files.');
  process.exitCode = 1;
});
module.exports = {privateReader,summary,compare};
