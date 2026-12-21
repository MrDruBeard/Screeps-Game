const test=require('node:test'),assert=require('node:assert/strict');
const infra=require('../src/infrastructure'),fort=require('../src/fortify'),{preview}=require('../src/traffic');
const terrainMap=require('node:fs').readFileSync(__dirname+'/w19n23-terrain.txt','utf8').replace(/\s/g,'');
const pos=i=>({x:i%50,y:Math.floor(i/50)});
const base=require('./w19n23-core.json');
const objects=Object.entries(base).flatMap(([type,tiles])=>tiles.map(i=>({type,...pos(i)})));
const layout={terrainMap,structures:objects,controller:pos(1276),sources:[pos(892),pos(911)],minerals:[pos(171)]};
const limits={tower:[0,0,0,1,1,2,2,3,6],extension:[0,0,5,10,20,30,40,50,60],
 storage:[0,0,0,0,1,1,1,1,1],link:[0,0,0,0,0,2,3,4,6],terminal:[0,0,0,0,0,0,1,1,1]};
Object.assign(global,{FIND_STRUCTURES:'structures',FIND_SOURCES:'sources',FIND_MINERALS:'minerals',
 FIND_MY_CREEPS:'workers',FIND_CONSTRUCTION_SITES:'sites',FIND_HOSTILE_CREEPS:'hostiles',
 CONTROLLER_STRUCTURES:limits,Game:{time:100,shard:{name:'shard3'}},OK:0,RESOURCE_ENERGY:'energy'});
const structure=p=>({structureType:p.type,pos:{x:p.x,y:p.y},my:true});
function fixture(level=3){
 const r={name:'W19N23',structures:objects.map(structure),sites:[],workers:[],
  energyAvailable:800,energyCapacityAvailable:800,controller:{level,my:true,pos:layout.controller},
  sources:layout.sources.map(pos=>({pos})),minerals:layout.minerals.map(pos=>({pos})),
  memory:{planner:{},defensiveBudget:{enabled:true,tick:100}},
  find(k){return this[k]||[];},getTerrain:()=>({get:(x,y)=>+terrainMap[y*50+x]}),
  createConstructionSite(x,y,type){this.sites.push(structure({x,y,type}));return 0;}};
 for(const i of preview.core.concat(preview.gates))r.structures.push(structure({type:'rampart',...pos(i)}));
 return r;
}
const run=r=>infra.run(r,r.sites,fort,preview);
test('next tier reserves storage and ten extensions without placing locked structures',()=>{
 const r=fixture();r.memory.defensiveBudget.enabled=false;run(r);
 assert.equal(r.sites.length,0);
 const plan=r.memory.planner.core;
 assert.equal(plan.length,11);
 assert.deepEqual(plan[0],{level:4,type:'storage',x:28,y:18});
 assert.ok(plan.slice(1).every(p=>p.level===4&&p.type==='extension'&&(p.x+p.y)%2===0));
 assert.deepEqual(plan,infra.advisory(layout,3).filter(p=>p.stage==='next').map(({stage,...p})=>p));
});
test('all projected stages preserve access and respect capacity',()=>{
 const all=infra.advisory(layout,3);
 assert.deepEqual(all.filter(p=>p.type==='tower').slice(0,2).map(p=>[p.level,p.x,p.y]),[[5,7,25],[7,42,21]]);
 assert.equal(new Set(all.map(p=>p.x+50*p.y)).size,all.length);
 for(let level=4;level<=8;level++){
  const r=fixture(level),proposed=all.filter(p=>p.level<=level).map(structure);
  const structures=r.structures.concat(proposed);
  assert.ok(fort.accessible(r,preview,structures,true),'access at '+level);
  for(const [type,cap] of Object.entries(limits)){
   const n=structures.filter(s=>s.structureType===type).length;
   assert.ok(n<=cap[level],type);
   if(['tower','extension'].includes(type))assert.equal(n,cap[level]);
  }
 }
});
test('storage starts with extensions, counts sites and pauses on emergency or stale surplus',()=>{
 const r=fixture(4);run(r);
 assert.deepEqual(r.sites.map(s=>s.structureType),['storage','extension','extension']);
 run(r);assert.equal(r.sites.filter(s=>s.structureType==='storage').length,1);
 r.memory.defensiveObjective={tier:'emergency'};run(r);assert.equal(r.sites.length,6);
 delete r.memory.defensiveObjective;r.memory.defensiveBudget.tick--;run(r);assert.equal(r.sites.length,6);
});
test('additional tower and private protection follow the unlock and shield critical buildings first',()=>{
 const r=fixture(5);r.structures.push(...infra.advisory(layout,3).filter(p=>p.level===4).map(structure));
 run(r);assert.deepEqual(r.sites,[structure({type:'rampart',x:28,y:18})]);
 r.structures.push(r.sites.pop());run(r);
 assert.deepEqual(r.sites[0],structure({type:'tower',x:7,y:25}));
 assert.equal(r.sites.filter(s=>s.structureType==='link').length,2);
});
test('shield expansion uses a single site and respects room cap, protected lanes and CPU',()=>{
 const r=fixture();Game.cpu={bucket:100,limit:20,getUsed:()=>0};run(r);delete Game.cpu;
 assert.equal(r.sites.length,0);run(r);run(r);assert.equal(r.sites.length,1);
 assert.equal(r.sites[0].structureType,'rampart');
 const full=fixture(4);full.sites=Array(50).fill(structure({x:5,y:5,type:'road'}));run(full);
 assert.equal(full.sites.length,50);
 const hot=fixture(4);hot.memory.traffic={tiles:{'28:18':{hits:20}}};run(hot);
 assert.ok(!hot.memory.planner.core.some(p=>p.x===28&&p.y===18));
});

test('home planner refreshes stale preview before road scoring and retains existing Memory',()=>{
 const r=fixture();
 const spawn=r.structures.find(s=>s.structureType==='spawn');
 r.spawns=[spawn];
 r.memory.planner={rcl:3,lastRun:99,legacy:true,core:[{type:'link',x:29,y:17}]};
 for(const point of [...r.sources,r.controller])point.pos.findInRange=()=>[{}];
 const context={module:{exports:{}},Game,FIND_MY_SPAWNS:'spawns',FIND_MY_STRUCTURES:'structures',
   FIND_CONSTRUCTION_SITES:'sites',FIND_SOURCES:'sources',FIND_STRUCTURES:'structures',
   require:n=>({infrastructure:infra,traffic:{preview},fortify:fort})[n]};
 require('node:vm').runInNewContext(require('node:fs').readFileSync(__dirname+'/../src/planner.js','utf8'),context);
 context.module.exports.run(r,{skipFallbackRoads:true});
 assert.equal(r.memory.planner.core.length,11);
 assert.equal(r.memory.planner.legacy,true);
 assert.equal(r.memory.planner.infrastructureTick,100);
 assert.ok(r.memory.planner.core.every(p=>p.level===4));
});

test('Command Centre shows next level first and later levels only when selected',async()=>{
 const elements=[],labels=[];
 const ctx={fillRect(){},fillText(s){labels.push(s);}};
 const doc={createElement(tag){
  const el={tag,style:{},children:[],append(...xs){this.children.push(...xs);if(tag==='select')this.value??=xs[0].value;},
   setAttribute(){},addEventListener(event,fn){this[event]=fn;},replaceChildren(){this.children=[];},
   getContext:()=>ctx,prepend(){}};
  elements.push(el);return el;
 },getElementById(){return this.createElement('div');}};
 const report={level:3,current:Array(50).fill('.'.repeat(50)).join('\n'),infrastructure:infra.advisory(layout,3)};
 const win={};
 require('node:vm').runInNewContext(require('node:fs').readFileSync(__dirname+'/../dashboard/public/perimeter-view.js','utf8'),
  {window:win,document:doc,fetch:async()=>({ok:true,json:async()=>report})});
 await win.loadPerimeter();
 assert.equal(labels.length,11,elements[0].textContent);
 assert.equal(labels.filter(x=>x==='E').length,10);
 const select=elements.find(e=>e.tag==='select');
 labels.length=0;select.value=8;select.change();
 assert.equal(labels.filter(x=>x==='T').length,5);
 assert.equal(labels.filter(x=>x==='E').length,50);
});

test('essential route review compares alternatives without placing sites',()=>{
 const r=fixture(3), calls=[];
 const oldPF=global.PathFinder, oldRP=global.RoomPosition;
 global.RoomPosition=class {};
 global.PathFinder={CostMatrix:class {constructor(){this.values=new Map()}set(x,y,v){this.values.set(x+':'+y,v)}},
 search(origin,target,opts){
  const matrix=opts.roomCallback();
  calls.push({matrix,opts});
  return {incomplete:opts.swampCost===2,path:[{x:20,y:20}]};
 }};
 try {
  const routes=infra.compareRoutes(r,r.structures,r.sites,[{x:28,y:18}],preview);
  assert.equal(routes.length,3);
  assert.equal(calls.length,9);
  assert.ok(routes.every(q=>q.choices.length===2&&q.choices[0].mode==='existing'&&q.choices[1].mode==='bypass'));
  assert.ok(calls.every(c=>c.matrix.values.get('28:18')===255&&c.opts.maxOps===1500));
  assert.equal(r.sites.length,0);
  Game.cpu={bucket:100,limit:20,getUsed:()=>0};
  assert.equal(infra.compareRoutes(r,r.structures,r.sites,[],preview).length,0);
 }finally{global.PathFinder=oldPF;global.RoomPosition=oldRP;delete Game.cpu;}
});

test('route ranking balances shortcuts against construction investment',()=>{
 const existing={mode:'existing',length:20,travelTicks:60,buildCost:0};
 const costly={mode:'direct',length:19,travelTicks:57,buildCost:1500};
 const shortcut={mode:'direct',length:15,travelTicks:45,buildCost:300};
 assert.equal(infra.rankRoutes([costly,existing])[0],existing);
 assert.equal(infra.rankRoutes([existing,shortcut])[0],shortcut);
 assert.equal(infra.rankRoutes([]).length,0);
});

test('movement fatigue reflects loaded and empty worker bodies',()=>{
 assert.deepEqual([1,2,10].map(f=>infra.movementTicks(5,3,f)),[1,2,9]);
 assert.deepEqual([1,2,10].map(f=>infra.movementTicks(8,3,f)),[2,3,14]);
});

test('route delay penalties require fresh repeated observations and are bounded',()=>{
 assert.equal(infra.delayPenalty({hits:3,lastSeen:100,unfatiguedTravelDelayTicks:30},100),0);
 assert.equal(infra.delayPenalty({hits:4,lastSeen:100,unfatiguedTravelDelayTicks:12},100),3);
 assert.equal(infra.delayPenalty({hits:4,lastSeen:100,unfatiguedTravelDelayTicks:100},100),8);
 assert.equal(infra.delayPenalty({hits:4,lastSeen:100,unfatiguedTravelDelayTicks:12},601),0);
});

test('route demand uses bounded fresh arrival proxies and explicit fallback',()=>{
 assert.equal(infra.estimateDemand(null,100).kind,'assumed');
 assert.equal(infra.estimateDemand({arrivals:3,lastSeen:100},100).trips,100);
 assert.equal(infra.estimateDemand({arrivals:40,lastSeen:100},100).trips,20);
 assert.equal(infra.estimateDemand({arrivals:40,lastSeen:100},601).kind,'assumed');
 assert.equal(infra.estimateDemand({arrivals:2000,lastSeen:100},100).trips,500);
});

test('road investment must outperform the no-build alternative',()=>{
 const choice={mode:'direct',currentTicks:60,travelTicks:40,buildCost:300,maintenanceCost:5};
 assert.equal(infra.investmentReview([choice],10).recommendBuild,false);
 const result=infra.investmentReview([choice],20);
 assert.equal(result.recommendBuild,true);assert.equal(result.paybackTrips,16);assert.equal(result.netValue,95);
 assert.equal(infra.investmentReview([],20),null);
});

test('pending swamp road keeps terrain fatigue and remaining energy until completion',()=>{
 const r=fixture(3),oldPF=global.PathFinder,oldRP=global.RoomPosition;
 global.RoomPosition=class {};
 global.PathFinder={CostMatrix:class {set(){}},search:()=>({path:[{x:20,y:20}]})};
 r.getTerrain=()=>({get:()=>2});
 const road={structureType:'road',pos:{x:20,y:20},progress:400,progressTotal:1500};
 try{
  const routes=infra.compareRoutes(r,r.structures,[road],[],preview,true);
  assert.equal(routes.filter(q=>q.kind==='extension').length,2);
  const q=routes[0].choices[0];
  assert.equal(q.currentTicks,23);
  assert.equal(q.buildCost,1100);
  assert.equal(q.missing.length,0);
  assert.equal(q.pending.length,1);
  assert.equal(q.maintenanceCost,16);
  const built=infra.compareRoutes(r,r.structures.concat(road),[],[],preview)[0].choices[0];
  assert.equal(built.currentTicks,3);
  assert.equal(built.buildCost,0);
  assert.equal(built.maintenanceCost,0);
 }finally{global.PathFinder=oldPF;global.RoomPosition=oldRP;}
});
test('unfatigued delay alone cannot justify investment',()=>{
 const q={mode:'direct',currentTicks:20,travelTicks:20,delayTicks:50,buildCost:300};
 assert.equal(infra.investmentReview([q],100).recommendBuild,false);
});

test('RCL4 capacity placement below full energy is bounded and preserves guards',()=>{
 const r=fixture(4);r.energyAvailable=572;run(r);
 assert.deepEqual(r.sites.map(s=>s.structureType),['storage']);
 const low=fixture(4);low.energyAvailable=0;run(low);assert.deepEqual(low.sites.map(s=>s.structureType),['storage']);
 const emergency=fixture(4);emergency.energyAvailable=572;emergency.memory.defensiveObjective={tier:'emergency'};run(emergency);assert.equal(emergency.sites.length,0);
 const later=fixture(5);later.energyAvailable=572;run(later);assert.equal(later.sites.length,0);
});
