import core from '../scripts/bridge-core.js';

// Private service only. The gateway verifies identity, rate limits and
// records a private audit event before issuing a per-request 204.
const readers = new WeakMap();
const reply = (status, body) => Response.json(body, {
  status, headers: {'Cache-Control':'private, no-store'}
});
async function digest(source) {
  const response = await source.fetch('https://raw.githubusercontent.com/MrDruBeard/Screeps-Game/telemetry-data/latest-digest.json',
    {redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(4000)});
  if (response.status !== 200 || !response.body) throw Error('unavailable');
  const reader = response.body.getReader();
  const bytes = new Uint8Array(65536);
  let size = 0;
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      if (value.length > bytes.length-size) throw Error('limit');
      bytes.set(value,size);
      size += value.length;
    }
    return new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size));
  } finally { await reader.cancel(); }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'GET') return reply(405,{error:'read only'});
    if (url.origin !== 'https://bridge.internal' || url.search ||
        !['/v1/report/W19N23','/report'].includes(url.pathname)) return reply(404,{error:'unknown report'});
    try {
      const token = request.headers.get('Cf-Access-Jwt-Assertion');
      if (!token || !env.GATEWAY) return reply(403,{error:'denied'});
      const grant = await env.GATEWAY.fetch('https://gateway.internal/telemetry/read/W19N23',
        {method:'POST',headers:{'Cf-Access-Jwt-Assertion':token},redirect:'error'});
      if (grant.status !== 204) return reply(403,{error:'denied'});
    } catch { return reply(403,{error:'denied'}); }
    return renderVerified(url,env);
  }
};

export async function renderVerified(url,env) {
    try {
      if (!readers.has(env)) readers.set(env,core.bridge({backup:()=>digest(env.DIGEST_SOURCE ?? globalThis)}));
      const read = readers.get(env);
      const health = await read({kind:'health'});
      const room = await read({kind:'room',room:'W19N23'});
      if (health.capturedAt !== room.capturedAt || health.tick !== room.tick) throw Error('refresh');
      const advice = [];
      if (room.stale) advice.push('Check the scheduled backup before using these figures.');
      if (!health.value.complete || health.value.errors || health.value.failures)
        advice.push('Review the heartbeat and collector logs before proposing a fix.');
      if (url.pathname === '/report') {
        const {economy,roads,defense} = room.value;
        const status = room.stale ? 'Outdated backup' : advice.length ? 'Review needed' : 'Heartbeat complete';
        return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Command Centre · W19N23</title>
<style>body{background:#091624;color:#edf5ff;font:1.1rem/1.6 system-ui;margin:8vh auto;padding:1rem;max-width:42rem}
small,a{color:#80eddb}strong{color:${advice.length?'#ffd181':'#80eddb'}}section{padding:1rem;background:#122840;border-radius:1rem}
h1{margin:0}b{display:block;font-size:1.6rem}progress{width:100%;accent-color:#50dfbe}</style>
<main><small>SQUISHYAJ / COMMAND CENTRE</small><h1>W19N23 · shard3</h1>
<strong>${status}</strong><p>GitHub backup · ${room.capturedAt} · Tick ${room.tick}</p>
<section>Spawn energy<b>${economy.energy} / ${economy.capacity} · ${economy.state}</b>
<progress aria-label="Spawn energy" max="${Math.max(1,economy.capacity)}" value="${economy.energy}"></progress>
<p>${roads} roads · Towers ${defense.towers}</p>Consecutive failures ${health.value.failures} · Telemetry errors ${health.value.errors}</section>
${advice.map(line=>'<p>'+line+'</p>').join('')}<p><a href="./report">Refresh report</a> · Cached for up to 2 minutes</p></main></html>`,
          {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
            'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}});
      }
      return reply(200,{...room,health:health.value,advice});
    } catch { return reply(503,{error:'report unavailable'}); }
}
