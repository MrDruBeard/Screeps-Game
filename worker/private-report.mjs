import core from '../scripts/bridge-core.js';

// Private service only. The gateway verifies identity, rate limits and
// records a private audit event before issuing a per-request 204.
const readers = new WeakMap();
const reply = (status, body) => Response.json(body, {
  status, headers: {'Cache-Control':'private, no-store'}
});
async function digest(source) {
  const response = await source.fetch('https://digest.internal/latest-digest.json');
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
        url.pathname !== '/v1/report/W19N23') return reply(404,{error:'unknown report'});
    try {
      const token = request.headers.get('Cf-Access-Jwt-Assertion');
      if (!token || !env.GATEWAY) return reply(403,{error:'denied'});
      const grant = await env.GATEWAY.fetch('https://gateway.internal/telemetry/read/W19N23',
        {method:'POST',headers:{'Cf-Access-Jwt-Assertion':token},redirect:'error'});
      if (grant.status !== 204) return reply(403,{error:'denied'});
    } catch { return reply(403,{error:'denied'}); }
    try {
      if (!readers.has(env)) readers.set(env,core.bridge({backup:()=>digest(env.DIGEST_SOURCE)}));
      const read = readers.get(env);
      const health = await read({kind:'health'});
      const room = await read({kind:'room',room:'W19N23'});
      if (health.capturedAt !== room.capturedAt || health.tick !== room.tick) throw Error('refresh');
      const advice = [];
      if (room.stale) advice.push('Check the scheduled backup before using these figures.');
      if (!health.value.complete || health.value.errors || health.value.failures)
        advice.push('Review the heartbeat and collector logs before proposing a fix.');
      return reply(200,{...room,health:health.value,advice});
    } catch { return reply(503,{error:'report unavailable'}); }
  }
};
