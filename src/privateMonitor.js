// Only this module owns active segments. Coordinate through a shared selector
// before adding another consumer. Never publish or replace an unknown record.
const id=91;
let requested=-1,lastEvent='';
// Ephemeral only. Never serialize creep Memory, names or arbitrary strings.
function observation(creep,tick){
 const a=creep.memory.__dashboardAction;
 const fresh=a?.tick===tick;
 const label=value=>typeof value==='string'&&/^[a-zA-Z0-9:_-]{1,32}$/.test(value)?value:null;
 const coord=v=>Number.isInteger(v)&&v>=0&&v<50?v:null;
 return [label(creep.id),label(creep.memory.role),creep.pos?.x,creep.pos?.y,
  fresh?label(a.action):null,fresh?label(a.detail):null,
  fresh?coord(a.targetX):null,fresh?coord(a.targetY):null,
  creep.ticksToLive,creep.store?.energy,!!creep.memory.working];
}
function publish(room,raw,tick,heartbeat,bucket){
 if(!room?.controller?.my||!raw?.segments||typeof raw.setActiveSegments!=='function')return;
 if(Object.keys(raw.segments).some(k=>Number(k)!==id))return;
 const ready=requested===tick-1;
 raw.setActiveSegments([id]);requested=tick;
 if(!ready)return;
 const b=room.memory.defensiveBudget||{},objective=room.memory.defensiveObjective;
 const event=[room.controller.level,objective?.tier,objective?.id,b.enabled,heartbeat.failureCount].join('/');
 if(tick%5&&event===lastEvent)return;
 const old=raw.segments[id];
 if(old!==undefined&&old!==''){
   if(typeof old!=='string'||old.length>4096)return;
   let previous;try{previous=JSON.parse(old);}catch{return;}
   if(previous?.owner!=='midnight-v1'||previous.room!==room.name)return;
 }
 const a=(room.fortDefenses||[]).map(s=>s.hits).sort((x,y)=>x-y);
 const total=a.reduce((n,h)=>n+h,0),u=room.memory.controllerUpgradeBudget||{};
 const sample=room.memory.economy?.samples;
 const e=Array.isArray(sample)?sample[sample.length-1]:null;
 const c=room.memory.monitorTotals||{};
 const record={owner:'midnight-v1',v:1,room:room.name,tick,sourceTick:e?.tick,bucket,failures:heartbeat.failureCount||0,
  progress:room.controller.progress,level:room.controller.level,count:a.length,total,min:a[0],avg:a.length?Math.round(total/a.length):undefined,
  p10:a[Math.floor(a.length/10)],below:a.filter(h=>h<15000).length,drops:e?.droppedEnergy,
  emergency:b.emergencyTotal,routine:b.discretionaryTotal,observed:b.observedTicks,disabled:b.disabledTicks,
  capped:b.cappedCredit,cleared:b.clearedCredit,tower:c.tower||0,worker:c.worker||0,
  upgrade:c.upgrade||0,workers:c.workers,waits:c.waits||0,built:c.built||0,repairs:c.repairs||0,
  gaps:c.gaps||0,deficit:c.deficit,sites:c.sites,upgradeTick:u.tick};
 if(room.monitorRows?.length)record.rows=room.monitorRows;
 const encoded=JSON.stringify(record);
 if(encoded.length<=4096)raw.segments[id]=encoded;
 else{delete record.rows;raw.segments[id]=JSON.stringify(record);}
 lastEvent=event;
}
function run(){
 if(typeof RawMemory==='undefined'||Game.shard?.name!=='shard3')return;
 const room=Game.rooms.W19N23;
 if(!room?.controller?.my||!Game.cpu||Game.cpu.bucket<2000)return;
 const m=room.memory,c=m.monitorTotals||(m.monitorTotals={tower:0,worker:0,upgrade:0,waits:0,built:0,repairs:0});
 if(c.tick===Game.time)return;
 c.tick=Game.time;c.workers=0;
 const u=m.controllerUpgradeBudget;
 if(u?.tick===Game.time)c.upgrade+=u.spent||0;
 c.tower+=room.monitorTower||0;c.worker+=room.monitorWorker||0;
 let miners=0,haulers=0;
 for(const name in Game.creeps){
  const creep=Game.creeps[name];if(creep.room!==room||creep.spawning)continue;
  c.workers++;
  if(c.workers<=24&&Game.cpu.bucket>=4000){
   (room.monitorRows||(room.monitorRows=[])).push(observation(creep,Game.time));
  }
  if(creep.memory.role==='miner')miners++;
  if(creep.memory.role==='hauler')haulers++;
  const a=creep.memory.__dashboardAction;
  if(a?.tick!==Game.time)continue;
  if(a.action==='repair')c.repairs++;
  if(a.action==='build')c.built++;
  if(a.action==='idle'&&creep.memory.role==='repairer')c.waits++;
 }
 c.deficit=Number(!miners)+Number(!haulers);
 c.gaps=(c.gaps||0)+Number(c.deficit>0);
 c.sites=room.find(FIND_CONSTRUCTION_SITES).length;
 publish(room,RawMemory,Game.time,Memory.runtimeHeartbeat,Game.cpu.bucket);
}
module.exports={run,publish,observation};
