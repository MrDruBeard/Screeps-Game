import core from '../scripts/bridge-core.js';

const source = 'https://raw.githubusercontent.com/MrDruBeard/Screeps-Game/telemetry-data/latest-digest.json';
const protocols = ['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
const info = {name:'screeps-public-digest',version:'1.0.2'};
const catalog = {
  screeps_health:['health','Check shard3 heartbeat, failures and aggregate errors.'],
  screeps_room:['room','Summarize W19N23 energy, economy, roads, tower count and sample tick.'],
  screeps_economy:['economy','Read W19N23 spawn energy, capacity and economic state.'],
  screeps_defense:['defense','Read the W19N23 tower count only. This does not indicate combat readiness.'],
  screeps_freshness:['freshness','Check the public backup timestamp, age and heartbeat tick.']
};
const tools = Object.entries(catalog).map(([name,[,description]])=>({
  name,description:description+' Public GitHub snapshot only. Report stale data as historical.',
  inputSchema:{type:'object',properties:{},additionalProperties:false},
  annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:true}
}));
async function bounded(body,limit) {
  if (!body) throw Error('empty');
  const reader=body.getReader(), bytes=new Uint8Array(limit);
  let size=0;
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if (done) break;
      if (size+value.length>limit) throw Error('limit');
      bytes.set(value,size);
      size+=value.length;
    }
    return new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size));
  } finally { await reader.cancel(); }
}
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const error=(id,code,message,status=200)=>reply({jsonrpc:'2.0',id,error:{code,message}},status);
const object=x=>!!x && typeof x==='object' && !Array.isArray(x);
export function createWorker(get) {
  let stage='start';
  const query=core.bridge({backup:async signal=>{
    stage='fetch';
    let r;
    try {
      r=await get(source,{signal,redirect:'manual',headers:{Accept:'application/json','User-Agent':'SquishyAJ-Screeps-Bridge'}});
    } catch(e) {
      stage=signal.aborted?'timeout':e instanceof TypeError?'fetch-type-error':'network';
      throw e;
    }
    stage='github-'+r.status;
    if (r.status!==200) throw Error('unavailable');
    const raw=await bounded(r.body,65536);
    stage='validate';
    if (Date.parse(JSON.parse(raw).capturedAt)>Date.now()) stage='future';
    return raw;
  }});
  async function read(name) {
    const kind=catalog[name][0];
    const result=await query(['health','freshness'].includes(kind)?{kind}:{kind,room:'W19N23'});
    if (result.shard!=='shard3') throw Error('wrong shard');
    if (result.stale) result.warning='Historical backup over 30 minutes old. Check the backup workflow.';
    return result;
  }
  return {async fetch(request) {
    const url=new URL(request.url);
    if (url.search) return new Response(null,{status:400});
    if (url.pathname==='/' && request.method==='GET') {
      try { return reply({server:info,endpoint:'/mcp',tools:tools.map(t=>t.name),snapshot:await read('screeps_health')}); }
      catch { return reply({server:info,error:'Public snapshot unavailable',stage,clock:new Date().toISOString()},503); }
    }
    if (url.pathname==='/check' && request.method==='GET') return new Response(checkPage,
      {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
        'Content-Security-Policy':"default-src 'none'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'"}});
    if (url.pathname!=='/mcp') return new Response(null,{status:404});
    if (request.method!=='POST') return new Response(null,{status:405,headers:{Allow:'POST'}});
    if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||'')) return new Response(null,{status:415});
    let m;
    try { m=JSON.parse(await bounded(request.body,8192)); }
    catch { return error(null,-32700,'Parse error',400); }
    if (!object(m)||m.jsonrpc!=='2.0'||typeof m.method!=='string'||
        (m.id!==undefined && typeof m.id!=='string' && !Number.isSafeInteger(m.id)))
      return error(null,-32600,'Invalid request',400);
    if (m.id===undefined) return new Response(null,{status:202});
    const {id,method,params}=m;
    const ok=result=>reply({jsonrpc:'2.0',id,result});
    if (method==='initialize') return ok({protocolVersion:protocols.includes(params?.protocolVersion)?
      params.protocolVersion:protocols[0],capabilities:{tools:{listChanged:false}},serverInfo:info});
    if (method==='ping') return ok({});
    if (method==='tools/list') return ok({tools});
    if (method!=='tools/call') return error(id,-32601,'Method not found');
    if (!object(params)||typeof params.name!=='string'||!Object.hasOwn(catalog,params.name)||
       (params.arguments!==undefined && (!object(params.arguments)||Object.keys(params.arguments).length)))
      return error(id,-32602,'Expected a listed tool without arguments');
    try { return ok({content:[{type:'text',text:JSON.stringify(await read(params.name))}]}); }
    catch { return ok({isError:true,content:[{type:'text',text:'Public snapshot unavailable. Do not infer current colony state.'}]}); }
  }};
}
export default createWorker((...args)=>fetch(...args));

const checkPage = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>SquishyAJ · MCP check</title>
<style>body{font:1rem/1.6 system-ui;color:#ecf8ff;background:#0b1824;margin:6vh auto;padding:1rem;max-width:46rem}
small,a{color:#76edce}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#172d40;padding:1rem;border-radius:1rem}</style>
<small>SQUISHYAJ / SHARD3</small><h1>Bridge connection check</h1>
<p id="state">Checking the public GitHub snapshot…</p><pre id="out"></pre><a href="/check">Run again</a>
<script>
const state=document.querySelector('#state'),out=document.querySelector('#out');
let id=0;
async function rpc(method,params){
 const r=await fetch('/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
 body:JSON.stringify({jsonrpc:'2.0',id:++id,method,params})});
 const m=await r.json();
 if(!r.ok||m.id!==id||m.error||m.result.isError)throw Error(method);
 return m.result;
}
(async()=>{
 const init=await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'bridge-check',version:'1'}});
 out.textContent=init.serverInfo.name+' · '+init.serverInfo.version+'\\n';
 await fetch('/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})});
 const list=await rpc('tools/list',{});
 if(list.tools.length!==5)throw Error();
 let stale=false;
 for(const tool of list.tools){
  const data=JSON.parse((await rpc('tools/call',{name:tool.name,arguments:{}})).content[0].text);
  stale=stale||data.stale;
  out.textContent+='\\n'+tool.name+' · Tick '+data.tick+'\\n'+data.capturedAt+'\\n'+JSON.stringify(data.value,null,2)+'\\n';
 }
 state.textContent='5 of 5 tools responded · '+(stale?'Outdated backup':'Backup within 30 minutes');
})().catch(()=>{state.textContent='Check failed. See the bridge status for details.'});
</script></html>`;
