// Exact approved footprint. All targets are ephemeral room properties, never Memory.
const index = s => s.pos.y * 50 + s.pos.x;
const range = (i,j) => Math.max(Math.abs(i%50-j%50), Math.abs(Math.floor(i/50)-Math.floor(j/50)));
function jobs(p) {
  return [['core','rampart'],['roads','road'],['gates','rampart'],['walls','constructedWall']]
    .reduce((out,[group,type]) => out.concat(p[group].map(i => ({i,type,group}))), []);
}

// Check the fully closed friendly graph, including diagonal movement, before each placement.
function accessible(room,p,structures,checkService=false) {
  const terrain = room.getTerrain(), blocked = new Uint8Array(2500);
  let signature = 0;
  for (let i=0;i<2500;i++) {
    const t = terrain.get(i%50,Math.floor(i/50));
    signature = (signature*31 + (t&1 ? 1 : t&2 ? 2 : 0))|0;
    blocked[i] = t&1;
  }
  if (signature !== 590104221) return false;
  const sources = room.find(FIND_SOURCES);
  for (const s of sources.concat(room.controller,room.find(FIND_MINERALS))) blocked[index(s)] = 1;
  for (const s of structures) {
    if (!['road','container'].includes(s.structureType) && !(s.structureType==='rampart' && s.my))
      blocked[index(s)] = 1;
  }
  for (const i of p.walls) blocked[i] = 1;
  const queue = [p.core[0]], seen = new Uint8Array(2500);
  for (let k=0;k<queue.length;k++) {
    const i=queue[k];
    for (const d of [-51,-50,-49,-1,1,49,50,51]) {
      const j=i+d;
      if (j<0 || j>=2500 || Math.abs(j%50-i%50)>1 || seen[j] || blocked[j]) continue;
      seen[j]=1;
      queue.push(j);
    }
  }
  queue.shift();
  if(checkService) {
    for(const s of structures) {
      if(!['spawn','storage','tower','link','extension','terminal','container'].includes(s.structureType))continue;
      const i=index(s);
      if(![-51,-50,-49,-1,1,49,50,51].some(d=>seen[i+d]))return false;
    }
  }
  return p.roads.concat(p.gates).every(i=>seen[i]) &&
    [0,49].every(x=>queue.some(i=>i%50===x)) &&
    sources.concat(room.controller,room.find(FIND_MY_CREEPS)).every(s=>queue.some(i=>range(i,index(s))<=1)) &&
    p.core.concat(p.walls).every(j=>queue.some(i=>range(i,j)<=3));
}

function run(room,p,policy=require('defensivePolicy')) {
  if (!room.controller.my || room.name!=='W19N23' || !Game.shard || Game.shard.name!=='shard3') return;
  const structures = room.find(FIND_STRUCTURES);
  const map = new Map(structures.map(s=>[s.structureType+index(s),s]));
  room.fortRoads=new Set(p.roads);
  const plan = jobs(p);
  const defenses = [], missing = [];
  for (const job of plan) {
    const s = map.get(job.type+job.i);
    if (!s) missing.push(job);
    else if (job.type!=='road') {
      if (job.type==='rampart') {
        if (!s.my) return;
        if (s.isPublic) s.setPublic(false);
      }
      defenses.push(s);
    }
  }
  // Include private shields over owned infrastructure in the same repair ledger.
  const protectedTiles=new Set(structures.filter(s=>s.my&&
    ['tower','spawn','storage','extension','terminal','link'].includes(s.structureType)).map(index));
  for(const s of structures) {
    if(s.structureType!=='rampart'||!s.my||!protectedTiles.has(index(s))||defenses.includes(s))continue;
    if(s.isPublic)s.setPublic(false);
    defenses.push(s);
  }
  const sites=room.find(FIND_CONSTRUCTION_SITES);
  room.fortSite=sites.some(s=>plan.some(j=>j.i===index(s) && j.type===s.structureType));
  const rich = room.memory.economicPolicy && room.memory.economicPolicy.state==='surplus' &&
    room.energyAvailable>=room.energyCapacityAvailable*0.8 && room.controller.ticksToDowngrade>=3000;
  const hostiles = room.find(FIND_HOSTILE_CREEPS);
  const threat = hostiles.length>0;
  const floor = rich || threat ? 10000 : 3000;
  const target = s=>Math.min(s.hitsMax, floor);
  const weak = defenses.filter(s=>s.hits<target(s)).sort((a,b)=>a.hits-b.hits);
  room.fortBands = policy.repairBands(room.controller.level, rich?'surplus':'constrained', threat);
  const state = rich ? 'surplus' : 'constrained';
  const objective = policy.selectObjective(defenses,room.memory.defensiveObjective,room.controller.level,state,threat,!missing.length);
  room.memory.defensiveObjective = objective;
  room.fortDefenses = defenses;
  room.fortRepair = objective ? defenses.find(s=>s.id===objective.id) || null : null;
  const economic = room.memory.economicPolicy;
  const f = economic?.forecast;
  const enabled = rich && !threat && !missing.length && f && !economic.candidate &&
    Game.time-economic.lastEvaluationTick<=10 && !f.emergency && !f.reserve && !f.refillOverdue &&
    !f.deliveryRisk && !f.miningRisk && f.rate>0 && f.accessible>=Math.max(1000,room.energyCapacityAvailable);
  const stock = enabled ? policy.stock(room,structures) : null;
  // The weakest quarter of the normal target receives the highest share.
  const weakest = defenses.reduce((n,s)=>Math.min(n,s.hits/Math.min(s.hitsMax,room.fortBands.routine.stop)),1);
  const reinforce = weakest < 0.25 ? 0.40 : weakest < 0.5 ? 0.25 : 0.10;
  room.memory.defensiveBudget = policy.accrue(room.memory.defensiveBudget,Game.time,stock,enabled,room.name === 'W19N23' && room.controller?.level === 3 ? 0.10 : reinforce);
  room.fortCost = creep=>policy.repairCost(creep,room.fortRepair);
  room.repairClaims = new Map();
  room.fortCanSpend = cost=>policy.canSpend(room,cost);
  room.fortSpend = (cost,tower=false)=>{
    policy.spend(room,cost);
    const key=tower?'monitorTower':'monitorWorker';
    room[key]=(room[key]||0)+cost;
  };
  if (threat || !rich || !missing.length || Game.time%5 || room.controller.level<3 ||
      sites.length>=45 || weak.some(s=>s.hits<Math.min(7500,s.hitsMax))) return;
  const tower=map.get('tower'+p.core[1]), spawn=map.get('spawn'+p.core[0]);
  if (!spawn || !spawn.my || !tower || !tower.my || !tower.isActive() ||
      tower.store[RESOURCE_ENERGY]<tower.store.getCapacity(RESOURCE_ENERGY)*0.8) return;
  const pending=missing.filter(j=>!sites.some(s=>index(s)===j.i && s.structureType===j.type));
  const job=pending[0];
  if(!job)return;
  const x=job.i%50, y=Math.floor(job.i/50);
  if (job.group==='walls' && (structures.some(s=>index(s)===job.i) ||
      room.find(FIND_MY_CREEPS).some(c=>index(c)===job.i))) return;
  if (!accessible(room,p,structures)) return;
  return room.createConstructionSite(x,y,job.type);
}
module.exports={jobs,accessible,run};
