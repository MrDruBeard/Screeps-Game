import {renderVerified} from './private-report.mjs';

const host = 'https://screeps-bridge.squishyaj.workers.dev';
const fail = status => new Response(null,{status,headers:{'Cache-Control':'no-store'}});
const decode = part => Uint8Array.from(atob(part.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const parse = part => JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(decode(part)));
let cached;
async function verify(token,env,get) {
  const {ISSUER,AUDIENCE,OWNER_EMAIL} = env;
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(ISSUER) ||
      !AUDIENCE || !OWNER_EMAIL || !token || token.length>16384 ||
      !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return false;
  const [h,p,s] = token.split('.');
  const header = parse(h);
  if (header.alg!=='RS256' || !header.kid || header.crit) return false;
  if (cached?.issuer!==ISSUER || cached.until<=Date.now()) {
    const response = await get(ISSUER+'/cdn-cgi/access/certs',
      {redirect:'error',signal:AbortSignal.timeout(3000)});
    if (response.status!==200) return false;
    const {keys} = await response.json();
    if (!Array.isArray(keys) || keys.length>16) return false;
    cached = {issuer:ISSUER,keys,until:Date.now()+300000};
  }
  const jwk = cached.keys.find(k=>k.kid===header.kid && k.kty==='RSA');
  if (!jwk) return false;
  const key = await crypto.subtle.importKey('jwk',jwk,
    {name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),
    new TextEncoder().encode(h+'.'+p))) return false;
  const claims = parse(p), now = Math.floor(Date.now()/1000);
  return claims.iss===ISSUER && claims.type==='app' && Array.isArray(claims.aud) &&
    claims.aud.includes(AUDIENCE) && claims.email===OWNER_EMAIL &&
    Number.isSafeInteger(claims.exp) && claims.exp>now &&
    Number.isSafeInteger(claims.iat) && claims.iat<=now &&
    (claims.nbf===undefined || (Number.isSafeInteger(claims.nbf) && claims.nbf<=now));
}

// The audit database stores decisions only. Keep at most 1,024 slots.
export function createEdge(get,service) {
  return {async fetch(request,env) {
    const url = new URL(request.url);
    if (url.origin!==host || url.search ||
        !['/','/report','/v1/report/W19N23'].includes(url.pathname)) return fail(404);
    if (request.method!=='GET') return fail(405);
    let allowed = false;
    try {
      if ((await env.LIMITER.limit({key:'W19N23'})).success!==true) return fail(429);
      const token = request.headers.get('Cf-Access-Jwt-Assertion');
      try { allowed = await verify(token,env,get); } catch { allowed=false; }
      const result = await env.AUDIT.prepare(
        'INSERT OR REPLACE INTO decisions(slot, stamp, allowed) VALUES (abs(random() % 1024), ?, ?)'
      ).bind(Date.now(),allowed?1:0).run();
      if (result.success!==true || result.meta?.changes!==1) return fail(503);
      if (!allowed) return fail(403);
      if (url.pathname==='/') url.pathname='/report';
      return await service(url,env);
    } catch { return fail(503); }
  }};
}
export default createEdge((...args)=>fetch(...args),renderVerified);
