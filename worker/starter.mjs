import core from '../scripts/bridge-core.js';

const source = 'https://raw.githubusercontent.com/MrDruBeard/Screeps-Game/telemetry-data/latest-digest.json';
const protocols = ['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
const info = {name:'screeps-public-digest',version:'1.0.0'};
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
  const query=core.bridge({backup:async signal=>{
    const r=await get(source,{signal,redirect:'error',headers:{Accept:'application/json'}});
    if (r.status!==200) throw Error('unavailable');
    return bounded(r.body,65536);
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
      catch { return reply({server:info,error:'Public snapshot unavailable'},503); }
    }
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
