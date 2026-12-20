const test=require('node:test'), assert=require('node:assert/strict');
const {preview:p}=require('../src/traffic'), {run:fortify,jobs}=require('../src/fortify');
const policy=require('../src/defensivePolicy');
const run=(room,plan)=>fortify(room,plan,policy);
const {report}=require('../scripts/fortification-report');
const terrainMap=require('node:fs').readFileSync(__dirname+'/w19n23-terrain.txt','utf8').replace(/\s/g,'');
Object.assign(global,{Game:{time:5,shard:{name:'shard3'}},FIND_STRUCTURES:'structures',
  FIND_HOSTILE_CREEPS:'hostile',FIND_SOURCES:'sources',FIND_MINERALS:'minerals',
  FIND_MY_CREEPS:'workers',FIND_CONSTRUCTION_SITES:'sites',RESOURCE_ENERGY:'energy'});
function fixture(){
  const room={name:'W19N23',energyAvailable:800,energyCapacityAvailable:800,
    memory:{economicPolicy:{state:'surplus'}},controller:{my:true,level:3,ticksToDowngrade:9000,pos:{x:28,y:24}},
    structures:[{my:true,structureType:'spawn',pos:{x:25,y:17}},
      {my:true,structureType:'tower',pos:{x:24,y:14},isActive:()=>true,store:{energy:900,getCapacity:()=>1000}}],
    find(k){return this[k]||[];},getTerrain:()=>({get:(x,y)=>+terrainMap[y*50+x]}),
    createConstructionSite(x,y,type){return [y*50+x,type];}};
  return room;
}
test('all 62 intents retain friendly access and require repairs before advancing',()=>{
  const r=fixture(), plan=jobs(p);
  assert.equal(plan.length,62);
  for(const {i,type} of plan){
    assert.deepEqual(run(r,p),[i,type]);
    const s={id:type+i,pos:{x:i%50,y:Math.floor(i/50)},structureType:type,my:true,hits:1,hitsMax:300000};
    r.structures.push(s);
    if(type!=='road'){
      assert.equal(run(r,p),undefined);
      assert.equal(r.fortRepair,s);
    }
    s.hits=10000;
  }
  run(r,p);
  assert.equal(r.fortRepair.structureType,'constructedWall'); // last emergency retains its stop band
  r.fortRepair.hits=20000;
  run(r,p);
  assert.equal(r.fortRepair.structureType,'rampart');
  r.hostile=[{pos:{x:1,y:6}}];
  run(r,p);
  assert.equal(r.fortRepair.structureType,'rampart');
  assert.equal(r.fortCanSpend(1),false); // suspend reinforcement during combat
  r.hostile=[];
  r.structures.at(-1).hits=9000;
  run(r,p);
  assert.equal(r.fortRepair,r.structures.at(-1));
});
test('no placement under threat, wrong room, depleted reserves, reserved queue capacity or changed terrain',()=>{
  for(const change of [{hostile:[{}]},{name:'W1N1'},{energyAvailable:100},{sites:Array.from({length:45},()=>({pos:{x:25,y:17},structureType:'rampart'}))},
    {getTerrain:()=>({get:()=>0})},{memory:{}}]){
    assert.equal(run(Object.assign(fixture(),change),p),undefined);
  }
  const r=fixture();r.structures[1].store.energy=799;
  assert.equal(run(r,p),undefined);
});
test('snapshot costs count gate paving separately and discount partial work',()=>{
  const l={terrainMap,structures:[],sites:[],sources:[],controller:{x:28,y:24}};
  assert.equal(report(l).progress.cost,10242);
  l.structures.push({x:47,y:22,type:'rampart',hits:10000});
  l.sites.push({x:47,y:22,type:'road',progress:50,progressTotal:300});
  const a=report(l).progress;
  assert.equal(a.cost,10091);assert.equal(a.ready,1);assert.equal(a.sites,1);
});

test('archived closure needs private gates and detects diagonal gaps and tunnels',()=>{
  const structures=jobs(p).map(({i,type})=>({x:i%50,y:Math.floor(i/50),type,hits:10000,isPublic:false}));
  const layout={terrainMap,structures,sites:[],sources:[],controller:{x:28,y:24}};
  const progress=()=>report(layout).progress;
  assert.equal(progress().outerAccess,'closed');
  assert.equal(progress().privateGates,2);
  assert.equal(progress().cost,0);
  const gate=structures.find(s=>s.type==='rampart' && s.x===47);
  gate.isPublic=true;
  assert.equal(progress().outerAccess,'open');
  gate.isPublic=false;
  const gap=structures.find(s=>s.type==='constructedWall' && s.x===47 && s.y===23);
  gap.hits=0;
  assert.equal(progress().outerAccess,'open');
  gap.hits=10000;
  const tunnel={...layout,structures:structures.concat(Array.from({length:18},(_,y)=>({x:25,y,type:'road'})))};
  assert.equal(report(tunnel).progress.outerAccess,'open');
  const summary=require('../scripts/backup-telemetry').buildSummary(
    {rooms:{W19N23:{layout,economy:{samples:[{tick:1}]}}}},new Date().toISOString(),Buffer.from('test'));
  assert.equal(summary.rooms[0].fortification.outerAccess,'closed');
});

test('queued fortification sites are skipped without blocking further placement',()=>{
 const r=fixture(), plan=jobs(p); const first=plan[0];
 r.sites=[{pos:{x:first.i%50,y:Math.floor(first.i/50)},structureType:first.type}];
 assert.deepEqual(run(r,p),[plan[1].i,plan[1].type]);
});

test('internal transfers, missing segments and economic risk cannot fund reinforcement',()=>{
 Object.assign(global,{FIND_DROPPED_RESOURCES:'drops',WORK:'work',REPAIR_POWER:100});
 const r=fixture();
 for(const {i,type} of jobs(p))r.structures.push({id:type+i,pos:{x:i%50,y:Math.floor(i/50)},structureType:type,my:true,hits:50000,hitsMax:300000});
 r.memory.economicPolicy={state:'surplus',lastEvaluationTick:Game.time,forecast:{rate:3,accessible:2000}};
 r.workers=[{pos:{x:12,y:12},store:{energy:0}}];
 r.drops=[{resourceType:'energy',amount:200}];
 const step=()=>{Game.time++;run(r,p);return r.memory.defensiveBudget.balance;};
 const before=Game.time;
 try {
  assert.equal(step(),0);
  r.drops[0].amount-=50;r.workers[0].store.energy+=50;
  assert.equal(step(),0);
  r.drops[0].amount+=150;
  assert.equal(step(),15);
  const id=r.fortRepair.id;
  r.structures.pop();
  assert.equal(step(),0);
  assert.equal(r.fortRepair.id,id);
  assert.equal(r.fortCanSpend(1),false);
  r.memory.economicPolicy.forecast.reserve=550;
  assert.equal(step(),0);
 } finally {Game.time=before;}
});

test('an extension shield is private and shares emergency repair policy',()=>{
 const r=fixture();
 const shield={id:'shield',my:true,isPublic:true,setPublic(v){this.isPublic=v;},pos:{x:23,y:17},structureType:'rampart',hits:1,hitsMax:300000};
 r.structures.push({pos:shield.pos,my:true,structureType:'extension'},shield);
 run(r,p);
 assert.equal(shield.isPublic,false);
 assert.equal(r.fortRepair,shield);
 assert.equal(r.memory.defensiveObjective.tier,'emergency');
});
