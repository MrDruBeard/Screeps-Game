import core from '../scripts/bridge-core.js';

// Local harness supplies the digest and a simulated authorization service.
// No network collector, token or deploy configuration.
const cache = new WeakMap();
function reply(status, body) {
  return Response.json(body, {status, headers:{'Cache-Control':'no-store'}});
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== 'http://localhost' || env.LOCAL_REPLAY !== 'enabled' || !env.AUTH)
      return reply(403,{error:'disabled'});
    if (request.method !== 'GET') return reply(405,{error:'read only'});
    const match = /^\/v1\/(health|freshness|errors|room|economy|defense)(?:\/([WE]\d{1,3}[NS]\d{1,3}))?$/.exec(url.pathname);
    if (!match || url.search || Boolean(match[2]) !== ['room','economy','defense'].includes(match[1]))
      return reply(400,{error:'invalid query'});
    try {
      const decision = await env.AUTH.fetch('https://local.invalid/telemetry/read');
      if (decision.status !== 204) return reply(403,{error:'forbidden'});
    } catch { return reply(403,{error:'forbidden'}); }
    if (!cache.has(env))
      cache.set(env,core.bridge({backup:()=>env.DIGEST}));
    try {
      return reply(200, await cache.get(env)({kind:match[1],room:match[2]}));
    } catch {
      return reply(503,{error:'telemetry unavailable'});
    }
  }
};
