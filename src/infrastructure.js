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
module.exports={project,run};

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
