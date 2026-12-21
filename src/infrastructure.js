// W19N23 only. The game materializes at most the next tier. The offline
// Command Centre can project later tiers against the same captured geometry.
const extensions = [0,0,5,10,20,30,40,50,60];
const anchors = [
  [3,'tower',24,14], [4,'storage',28,18],
  [5,'tower',7,25], [5,'link',29,17], [5,'link',43,18],
  [6,'terminal',29,18], [6,'link',13,19],
  [7,'tower',42,21],
  [8,'tower',10,22], [8,'tower',39,21], [8,'tower',24,13],
];
const first = [[21,15],[21,17],[21,19],[23,13],[25,13],[27,13],[26,14],[28,14],[28,16],[29,19]];
const key = (x,y)=>50*y+x;
const shieldOrder = ['spawn','tower','storage','terminal','link','extension'];

function project(objects, horizon, clear) {
  const occupied=new Set(objects.map(s=>key(s.x,s.y)));
  const count={}, result=[], needed={};
  for(const s of objects) count[s.type]=(count[s.type]||0)+1;
  function add(level,type,x,y) {
    const i=key(x,y);
    if(occupied.has(i)||!clear(x,y,type))return false;
    occupied.add(i);
    result.push({level,type,x,y});
    count[type]=(count[type]||0)+1;
    return true;
  }
  for(let level=3;level<=Math.min(horizon,8);level++) {
    for(const [unlock,type,x,y] of anchors) {
      if(unlock!==level)continue;
      needed[type]=(needed[type]||0)+1;
      if((count[type]||0)>=needed[type])continue;
      // Keep a blocked hub or outpost local. Leave it pending if no safe tile remains.
      if(add(level,type,x,y))continue;
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]) {
        if(add(level,type,x+dx,y+dy))break;
      }
    }
    const missing=()=> (count.extension||0)<extensions[level];
    for(const [x,y] of first)if(missing())add(level,'extension',x,y);
    for(let r=2;r<=10&&missing();r++)for(let dx=-r;dx<=r&&missing();dx++) {
      for(let dy=-r;dy<=r&&missing();dy++) {
        if(Math.max(Math.abs(dx),Math.abs(dy))!==r||(dx+dy)%2)continue;
        add(level,'extension',25+dx,17+dy);
      }
    }
  }
  return result;
}


 // Compare complete paths without placing sites. Existing roads and direct
 // alternatives share the same obstacle matrix and reserved footprints.
function movementTicks(weight,move,fatigue) {
  return Math.max(1,Math.ceil(weight*fatigue/(2*move)));
}
function rankRoutes(choices, trips=100, tickValue=1) {
  const valid=choices.filter(c=>Number.isFinite(c.travelTicks)&&Number.isFinite(c.buildCost));
  const cost=c=>c.travelTicks*trips*tickValue+c.buildCost+(c.maintenanceCost||0);
  return valid.slice().sort((a,b)=>cost(a)-cost(b)||a.buildCost-b.buildCost||a.travelTicks-b.travelTicks);
}
function delayPenalty(tile,tick) {
  if(!tile||tile.hits<4||!Number.isFinite(tile.lastSeen)||tick-tile.lastSeen>500||tick<tile.lastSeen)return 0;
  return Math.min(8,Math.max(0,Math.ceil((tile.unfatiguedTravelDelayTicks||0)/tile.hits)));
}
function estimateDemand(observation,tick) {
  // Decay .75 per 250 ticks implies roughly 1000 ticks of effective
  // observation history at steady state. Arrivals are not round trips.
  if(!observation||!Number.isFinite(observation.arrivals)||observation.arrivals<4||!Number.isFinite(observation.lastSeen)||tick-observation.lastSeen>500||tick<observation.lastSeen)return {trips:100,kind:'assumed'};
  return {trips:Math.max(1,Math.min(500,Math.round(observation.arrivals/2))),kind:'arrival-proxy'};
}
function investmentReview(choices,trips,tickValue=1) {
  const valid=choices.filter(c=>Number.isFinite(c.currentTicks)&&Number.isFinite(c.travelTicks)&&Number.isFinite(c.buildCost));
  if(!valid.length)return null;
  const baseline=Math.min(...valid.map(c=>c.currentTicks+(c.delayTicks||0)));
  const ranked=rankRoutes(valid,trips,tickValue);
  const best=ranked[0];
  const savings=Math.max(0,baseline-best.travelTicks);
  const cost=best.buildCost+(best.maintenanceCost||0);
  const net=savings*trips*tickValue-cost;
  return {baselineTicks:baseline,mode:best.mode,savingsPerTrip:savings,investment:cost,netValue:net,paybackTrips:savings*tickValue>0?Math.ceil(cost/(savings*tickValue)):null,recommendBuild:best.buildCost>0&&net>0};
}
function compareRoutes(room,structures,sites,plan,preview) {
  if(typeof PathFinder==='undefined'||typeof RoomPosition==='undefined')return [];
  const spawn=structures.find(s=>s.structureType==='spawn'&&s.my);
  if(!spawn)return [];
  const roads=new Set(structures.concat(sites).filter(s=>s.structureType==='road').map(s=>key(s.pos.x,s.pos.y)));
  const blocked=new Set(preview.walls);
  for(const s of structures.concat(sites))if(!['road','container','rampart'].includes(s.structureType)||s.structureType==='rampart'&&!s.my&&!s.isPublic)blocked.add(key(s.pos.x,s.pos.y));
  for(const p of plan)blocked.add(key(p.x,p.y));
  for(const p of room.find(FIND_SOURCES).concat(room.find(FIND_MINERALS),room.controller))blocked.add(key(p.pos.x,p.pos.y));
  const targets=room.find(FIND_SOURCES).map(s=>({kind:'source',pos:s.pos,range:1}));
  targets.push({kind:'controller',pos:room.controller.pos,range:2});
  const storage=structures.concat(sites).find(s=>s.structureType==='storage');
  if(storage&&room.controller.level>=4)targets.push({kind:'storage',pos:storage.pos,range:1});
  const terrain=room.getTerrain();
  const results=[];
  for(const target of targets){
    const choices=[];
    for(const mode of ['existing','direct','bypass']){
      if(Game.cpu&&(Game.cpu.bucket<5000||Game.cpu.getUsed()>Game.cpu.limit*.60))return results;
      const costs=new PathFinder.CostMatrix();
      for(const i of roads)costs.set(i%50,Math.floor(i/50),mode==='existing'?1:2);
      const traffic=room.memory.traffic?.tiles||{};
      if(mode==='bypass')for(const [coordinate,tile] of Object.entries(traffic)){
        const penalty=delayPenalty(tile,Game.time);
        if(!penalty)continue;
        const [x,y]=coordinate.split(':').map(Number);
        if(!Number.isInteger(x)||!Number.isInteger(y)||x<1||x>48||y<1||y>48)continue;
        costs.set(x,y,(roads.has(key(x,y))?1:terrain.get(x,y)===2?5:2)+penalty);
      }
      for(const i of blocked)costs.set(i%50,Math.floor(i/50),255);
      const result=PathFinder.search(spawn.pos,{pos:target.pos,range:target.range},{maxRooms:1,maxOps:1500,plainCost:2,swampCost:mode==='direct'?2:5,roomCallback:()=>costs});
      if(result.incomplete)continue;
      const missing=result.path.filter(p=>!roads.has(key(p.x,p.y)));
      const delayTicks=result.path.reduce((n,p)=>n+2*delayPenalty(traffic[p.x+':'+p.y],Game.time),0);
      const travelTicks=result.path.length*(movementTicks(5,3,1)+movementTicks(8,3,1))+delayTicks;
      const currentTicks=result.path.reduce((n,p)=>{
        const f=roads.has(key(p.x,p.y))?1:terrain.get(p.x,p.y)===2?10:2;
        return n+movementTicks(5,3,f)+movementTicks(8,3,f);
      },0);
      choices.push({mode,length:result.path.length,travelTicks,currentTicks,delayTicks,missing:missing.map(p=>({x:p.x,y:p.y})),buildCost:missing.reduce((n,p)=>n+(terrain.get(p.x,p.y)===2?1500:300),0),maintenanceCost:missing.reduce((n,p)=>n+(terrain.get(p.x,p.y)===2?5:1),0)});
    }
    const demand=estimateDemand(room.memory.traffic?.destinations?.[target.pos.x+':'+target.pos.y],Game.time);
    const ranked=rankRoutes(choices,demand.trips);
    results.push({kind:target.kind,x:target.pos.x,y:target.pos.y,choices,demand,investment:investmentReview(choices,demand.trips),preferred:ranked[0]?.mode||null});
  }
  return results;
}

function run(room,sites,fortify,preview) {
  const level=room.controller.level, mem=room.memory.planner;
  const structures=room.find(FIND_STRUCTURES);
  const all=structures.concat(sites);
  const terrain=room.getTerrain();
  const keep=room.find(FIND_SOURCES).concat(room.find(FIND_MINERALS),room.controller);
  const clear=(x,y,type)=>terrain.get(x,y)===0 &&
    !preview.roads.includes(key(x,y)) && !preview.walls.includes(key(x,y)) &&
    !keep.some(s=>Math.max(Math.abs(x-s.pos.x),Math.abs(y-s.pos.y))<=(type==='link'?0:2)) &&
    !(room.memory.traffic?.tiles?.[x+':'+y]?.hits>=10);
  const objects=all.map(s=>({type:s.structureType,x:s.pos.x,y:s.pos.y}));
  const plan=project(objects,level+1,clear);
  mem.core=plan;
  mem.infrastructureTick=Game.time;
  if(!mem.routeReview||Game.time-mem.routeReview.tick>=100){
    if(typeof PathFinder!=='undefined'&&(!Game.cpu||Game.cpu.bucket>=5000&&Game.cpu.getUsed()<Game.cpu.limit*.5))mem.routeReview={tick:Game.time,routes:compareRoutes(room,structures,sites,plan,preview)};
  }
  const budget=room.memory.defensiveBudget;
  if(!budget?.enabled||budget.tick!==Game.time||room.memory.defensiveObjective?.tier==='emergency'||
     room.energyAvailable<room.energyCapacityAvailable||sites.length>=50||
     (Game.cpu && (Game.cpu.bucket<2000||Game.cpu.getUsed()>Game.cpu.limit*0.65)))return;
  if(structures.some(s=>s.my && s.structureType==='tower' && s.store &&
      s.store[RESOURCE_ENERGY]<s.store.getCapacity(RESOURCE_ENERGY)*0.8))return;
  const pending=new Set(sites.map(s=>key(s.pos.x,s.pos.y)));
  const shielded=new Set(all.filter(s=>s.structureType==='rampart').map(s=>key(s.pos.x,s.pos.y)));
  const unprotected=structures.filter(s=>s.my&&shieldOrder.includes(s.structureType)&&
    !shielded.has(key(s.pos.x,s.pos.y))&&!pending.has(key(s.pos.x,s.pos.y)))
    .sort((a,b)=>shieldOrder.indexOf(a.structureType)-shieldOrder.indexOf(b.structureType));
  const next=unprotected[0];
  const jobs=plan.filter(p=>p.level<=level && !(p.type==='tower' && room.memory.buildTower===false));
  const shieldPending=sites.some(s=>s.structureType==='rampart');
  const critical=next && next.structureType!=='extension';
  if(next && !shieldPending && (critical||(!sites.length&&!jobs.length))) {
    room.createConstructionSite(next.pos.x,next.pos.y,'rampart');
    return;
  }
  if(!jobs.length||shieldPending)return;
  const batch=jobs.slice(0,Math.min(3,50-sites.length));
  const obstacles=all.concat(batch.map(p=>({pos:p,structureType:p.type})));
  if(!fortify.accessible(room,preview,obstacles,true))return;
  for(const p of batch) {
    const cap=CONTROLLER_STRUCTURES[p.type]?.[level]||0;
    if((objects.filter(s=>s.type===p.type).length)>=cap)continue;
    if(room.createConstructionSite(p.x,p.y,p.type)===OK)objects.push(p);
  }
}
module.exports={project,run,compareRoutes,rankRoutes,movementTicks,delayPenalty,estimateDemand,investmentReview};

// Offline only. A projection does not modify reservations in room Memory.
function advisory(layout, level, traffic=[]) {
  const keep=[...layout.sources,...(layout.minerals||[]),layout.controller];
  const hot=new Set(traffic.filter(t=>t.hits>=10).map(t=>key(t.x,t.y)));
  return project(layout.structures.concat(layout.sites||[]),8,(x,y,type)=>
    layout.terrainMap[key(x,y)]==='0'&&!hot.has(key(x,y))&&
    keep.every(p=>Math.max(Math.abs(x-p.x),Math.abs(y-p.y))>(type==='link'?0:2)))
    .map(p=>({...p,stage:p.level<=level?'available':p.level===level+1?'next':'outlook'}));
}
module.exports.advisory=advisory;
