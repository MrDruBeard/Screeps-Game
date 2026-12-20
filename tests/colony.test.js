'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const defense = require('../src/defense');
const expedition = require('../src/expedition');
const planner = require('../src/planner');

Object.assign(global, {
  HEAL:'heal', RANGED_ATTACK:'ranged', ATTACK:'attack', WORK:'work', CLAIM:'claim',
  CARRY:'carry', MOVE:'move', RESOURCE_ENERGY:'energy', TOWER_ENERGY_COST:10,
  STRUCTURE_TOWER:'tower', STRUCTURE_STORAGE:'storage', STRUCTURE_LINK:'link',
  STRUCTURE_SPAWN:'spawn', STRUCTURE_KEEPER_LAIR:'lair', STRUCTURE_CONTAINER:'container',
  STRUCTURE_EXTENSION:'extension', FIND_HOSTILE_CREEPS:1, FIND_HOSTILE_STRUCTURES:2,
  FIND_MY_CREEPS:3, FIND_MY_STRUCTURES:4, FIND_SOURCES:5, FIND_MY_SPAWNS:6,
  FIND_SOURCES_ACTIVE:7, FIND_MINERALS:8, FIND_MY_CONSTRUCTION_SITES:9,
  FIND_CONSTRUCTION_SITES:10, FIND_STRUCTURES:11, LOOK_STRUCTURES:'structure', LOOK_CONSTRUCTION_SITES:'site',
  BODYPART_COST:{ ranged:150, claim:600, move:50, carry:50, work:100 },
  OK:0, ERR_NOT_IN_RANGE:-9, TERRAIN_MASK_WALL:1,
  RoomPosition:class { constructor(x,y,roomName) { Object.assign(this,{x,y,roomName}); } },
  PathFinder:{ search:() => ({ path:[{}], incomplete:false }) }
});

function fixture() {
  function room(name, my) {
    return { name, memory:{}, controller:{ my, ticksToDowngrade:9000, pos:{ inRangeTo:()=>false } },
      energyAvailable:1000, energyCapacityAvailable:1000, objects:{},
      getTerrain:()=>({get:()=>0}), lookAt:()=>[], lookForAt:()=>[],
      find(type, opts) {
        const list = this.objects[type] || [];
        return opts ? list.filter(opts.filter) : list;
      } };
  }
  const home = room('W1N1', true), away = room('W1N2', false);
  away.objects[FIND_SOURCES] = [{id:'source',pos:{inRangeTo:()=>false}}];
  global.Game = { time:2000, creeps:{}, rooms:{ W1N1:home }, cpu:{bucket:10000},
    gcl:{level:2}, map:{ describeExits:()=>({1:away.name}) } };
  const task = home.memory.expedition = { mode:'scout', target:away.name };
  function launch() {
    const plan = expedition.plan(home);
    assert.ok(plan);
    task[plan.memory.job === 'guard' ? 'guard' : 'launched'] = Game.time;
    return { memory:{ home:home.name, ...plan.memory }, room:home, ticksToLive:1200,
      moveTo(pos) { this.destination = pos.roomName; } };
  }
  return {home,away,task,launch};
}

test('tower prioritizes healers, attacks scouts and heals only when threats clear', () => {
  const {home} = fixture();
  const enemy = part => ({getActiveBodyparts:p=>Number(p===part), pos:{}});
  const guard = enemy(ATTACK), medic = enemy(HEAL), scout = enemy(MOVE);
  const calls = [];
  const tower = {structureType:'tower', isActive:()=>true, store:{energy:10},
    attack:c=>calls.push(c), heal:c=>calls.push(c)};
  home.objects[FIND_MY_STRUCTURES] = [tower];
  home.objects[FIND_HOSTILE_CREEPS] = [guard,scout,medic];
  const patient = {hits:10,hitsMax:100};
  home.objects[FIND_MY_CREEPS] = [patient];
  assert.deepEqual(defense.run(home), [{pos:guard.pos,range:2}]);
  home.objects[FIND_HOSTILE_CREEPS] = [scout];
  defense.run(home);
  home.objects[FIND_HOSTILE_CREEPS] = [];
  defense.run(home);
  tower.store.energy = 9;
  defense.run(home);
  assert.deepEqual(calls,[medic,scout,patient]);
});

test('only nearby civilians flee', () => {
  const hazards = [{pos:{},range:4}];
  const c = { memory:{role:'miner'}, pos:{inRangeTo:()=>true,getDirectionTo:()=>2},
    move(dir) { this.direction = dir; } };
  assert.equal(defense.retreat(c,hazards),true);
  assert.equal(c.direction,2);
  c.memory.role = 'defender';
  assert.equal(defense.retreat(c,hazards),false);
  c.memory.role = 'miner';
  c.pos.inRangeTo = ()=>false;
  assert.equal(defense.retreat(c,hazards),false);
});

test('one scout records neighboring sources and returns without escalating', () => {
  const {home,away,task,launch} = fixture();
  const c = launch();
  expedition.run(c);
  assert.equal(c.destination,away.name);
  c.room = Game.rooms[away.name] = away;
  expedition.run(c);
  assert.equal(c.destination,home.name);
  assert.deepEqual(home.memory.neighbors[away.name].sources,['source']);
  assert.equal(task.finished,true);
  assert.equal(expedition.plan(home),null);
});

test('core preview avoids walls and occupied tiles and skips existing storage', () => {
  const {home} = fixture();
  home.controller.pos = {x:40,y:40};
  home.getTerrain = ()=>({get:x=>x===23 ? 1 : 0});
  home.lookAt = (x,y)=>y===23 ? [{type:'structure'}] : [];
  home.objects[FIND_MY_STRUCTURES] = [{structureType:'storage'}];
  const core = planner.corePlan(home,{pos:{x:25,y:25}},[]);
  assert.deepEqual(core.map(p=>p.type),['tower','link']);
  assert.ok(core.every(p=>p.x!==23 && p.y!==23));
  assert.equal(new Set(core.map(p=>p.x+','+p.y)).size,2);
});

test('remote launch requires adjacent fresh intel, full home and replacement headroom', () => {
  const {home,away,task} = fixture();
  task.mode = 'mine';
  assert.equal(expedition.plan(home),null);
  expedition.observe(home,away);
  assert.equal(expedition.plan(home).memory.job,'guard');
  home.energyAvailable--;
  assert.equal(expedition.plan(home),null);
  home.energyAvailable++;
  Game.creeps.m = {memory:{home:home.name,role:'miner'},ticksToLive:100};
  assert.equal(expedition.plan(home),null);
  Game.creeps = {};
  Game.time += 1501;
  assert.equal(expedition.plan(home),null);
  task.target = 'W3N3';
  assert.equal(expedition.plan(home),null);
});

test('miner returns a full load and counts only observed cargo decrease', () => {
  const {home,away,task,launch} = fixture();
  task.mode = 'mine';
  expedition.observe(home,away);
  const guard = Game.creeps.guard = launch();
  guard.memory.role = 'expedition';
  assert.equal(expedition.plan(home),null);
  guard.room = Game.rooms[away.name] = away;
  Game.time++;
  const c = launch();
  c.room = away;
  c.store = {energy:150,getFreeCapacity:()=>150-c.store.energy};
  expedition.run(c);
  assert.equal(c.destination,home.name);
  c.room = home;
  c.pos = {findClosestByPath:()=>({})};
  c.transfer = ()=>OK;
  expedition.run(c);
  assert.equal(task.returned,undefined);
  c.store.energy = 0;
  expedition.run(c);
  assert.equal(task.returned,150);
  assert.equal(c.destination,away.name);
  away.objects[FIND_HOSTILE_CREEPS] = [{}];
  c.room = away;
  expedition.run(c);
  assert.equal(task.paused,'outpost under attack');
  assert.equal(c.destination,home.name);
});

test('settlement checks GCL and reserves, claims, then hands off to a pioneer', () => {
  const {home,away,task,launch} = fixture();
  Object.assign(task,{mode:'settle',approvedRoom:away.name,x:22,y:25});
  expedition.observe(home,away);
  Game.gcl.level = 1;
  assert.equal(expedition.plan(home),null);
  Game.gcl.level = 2;
  home.energyAvailable = home.energyCapacityAvailable = 800;
  assert.equal(expedition.plan(home),null);
  home.energyAvailable = home.energyCapacityAvailable = 1000;
  const c = launch();
  c.room = Game.rooms[away.name] = away;
  c.claimController = ctrl=>{ctrl.my=true; return OK;};
  expedition.run(c);
  assert.equal(away.controller.my,true);
  Game.time++;
  expedition.run(c);
  const pioneer = launch();
  assert.equal(pioneer.memory.job,'pioneer');
  pioneer.room = away;
  let site;
  away.createConstructionSite = (...args)=>{site=args; return OK;};
  expedition.run(pioneer);
  assert.deepEqual(site,[22,25,'spawn']);
  away.objects[FIND_MY_SPAWNS] = [{}];
  expedition.run(pioneer);
  assert.equal(task.finished,true);
});

test('a blocked tile cancels the claim before controller ownership changes', () => {
  const {home,away,task,launch} = fixture();
  Object.assign(task,{mode:'settle',approvedRoom:away.name,x:22,y:25});
  expedition.observe(home,away);
  const c = launch();
  c.room = Game.rooms[away.name] = away;
  away.getTerrain = ()=>({get:()=>TERRAIN_MASK_WALL});
  c.claimController = ()=>assert.fail('must not claim');
  expedition.run(c);
  assert.equal(task.paused,'blocked spawn location');
  assert.equal(c.destination,home.name);
});

test('home emergency recalls the scout and a lost mission does not auto-relaunch', () => {
  const {home,away,task,launch} = fixture();
  const c = launch();
  c.room = Game.rooms[away.name] = away;
  assert.equal(expedition.plan(home),null);
  home.energyAvailable = 300;
  expedition.run(c);
  assert.equal(c.destination,home.name);
  assert.equal(task.paused,'home emergency');
  home.energyAvailable = 1000;
  assert.equal(expedition.plan(home),null);
});

test('tower construction needs explicit permission and respects pending site cap', () => {
  Object.assign(global,{CONTROLLER_STRUCTURES:{tower:{3:1}, extension:{3:0}}});
  const {home} = fixture();
  Object.assign(home.controller,{level:3,pos:{x:40,y:40,findInRange:()=>[{}]}});
  home.objects[FIND_MY_SPAWNS] = [{pos:{x:25,y:25}}];
  const placed = [];
  home.createConstructionSite = (...args)=>{placed.push(args); return OK;};
  planner.run(home,{skipFallbackRoads:true});
  assert.equal(placed.length,0);
  home.memory.buildTower = true;
  Game.time += 25;
  home.objects[FIND_CONSTRUCTION_SITES] = Array(50).fill({structureType:'road'});
  planner.run(home,{skipFallbackRoads:true});
  assert.equal(placed.length,0);
  Game.time += 25;
  home.objects[FIND_CONSTRUCTION_SITES] = [];
  planner.run(home,{skipFallbackRoads:true});
  assert.equal(placed.length,1);
  assert.equal(placed[0][2],'tower');
});

test('one peacetime repair protects tower reserves and full spawn pool', () => {
  const {home} = fixture();
  const calls = [];
  const tower = {structureType:'tower',isActive:()=>true,store:{energy:809,getCapacity:()=>1000},
    repair:s=>calls.push(s)};
  const container = {structureType:'container',hits:199,hitsMax:1000};
  home.objects[FIND_STRUCTURES] = [container];
  home.objects[FIND_MY_STRUCTURES] = [tower,tower];
  defense.run(home);
  tower.store.energy++;
  home.energyAvailable--;
  defense.run(home);
  home.energyAvailable++;
  defense.run(home);
  assert.deepEqual(calls,[container]);
  home.fortRepair={structureType:'rampart',hits:1};
  defense.run(home);
  tower.store.energy=809;
  defense.run(home);
  assert.deepEqual(calls,[container,home.fortRepair]);
});

test('a scout follows a two-exit route in both directions and never grants mining rights', () => {
  const {home,away,task,launch} = fixture();
  Game.map.describeExits = name=>({1:name===home.name ? away.name : 'W1N3'});
  Object.assign(task,{via:away.name,target:'W1N3'});
  const scout = launch();
  expedition.run(scout);
  assert.equal(scout.destination,away.name);
  scout.room = Game.rooms[away.name] = away;
  expedition.run(scout);
  assert.equal(scout.destination,'W1N3');
  scout.room = Game.rooms.W1N3 = {...away,name:'W1N3'};
  expedition.run(scout);
  assert.equal(scout.destination,away.name);
  assert.ok(home.memory.neighbors.W1N3);
  assert.equal(home.memory.settlementCandidate,away.name);
  home.memory.expedition = {mode:'mine',target:'W1N3',via:away.name};
  assert.equal(expedition.plan(home),null);
});

test('recommended rooms need separate approval for the exact target', () => {
  const {home,away,task} = fixture();
  expedition.observe(home,away);
  assert.equal(expedition.recommend(home),away.name);
  Object.assign(task,{mode:'settle',x:22,y:25,approvedRoom:'W1N3'});
  assert.equal(expedition.plan(home),null);
  task.approvedRoom = away.name;
  assert.equal(expedition.plan(home).memory.job,'claimer');
});

test('guard engages locally, a normal handoff allows renewal and early guard loss pauses', () => {
  const {home,away,task,launch} = fixture();
  task.mode = 'mine';
  expedition.observe(home,away);
  const guard = Game.creeps.guard = launch();
  guard.memory.role = 'expedition';
  guard.room = Game.rooms[away.name] = away;
  const enemy = {};
  away.objects[FIND_HOSTILE_CREEPS] = [enemy];
  guard.pos = {findClosestByRange:()=>enemy};
  let attacked;
  guard.rangedAttack = c=>{attacked=c;return OK;};
  expedition.run(guard);
  assert.equal(attacked,enemy);
  away.objects[FIND_HOSTILE_CREEPS] = [];
  Game.time++;
  const miner = launch();
  guard.ticksToLive = 50;
  expedition.run(miner);
  assert.equal(task.launched,undefined);
  delete Game.creeps.guard;
  Game.time += 1510;
  assert.equal(expedition.plan(home).memory.job,'guard');
  task.guard = Game.time - 100;
  assert.equal(expedition.plan(home),null);
  assert.equal(task.paused,'guard lost');
});

test('core preview keeps high-traffic lanes open', () => {
  const {home} = fixture();
  home.controller.pos = {x:40,y:40};
  const spawn = {pos:{x:25,y:25}};
  const [tile] = planner.corePlan(home,spawn,[]);
  home.memory.traffic = {tiles:{[tile.x+':'+tile.y]:{hits:10}}};
  assert.ok(planner.corePlan(home,spawn,[]).every(p=>p.x!==tile.x || p.y!==tile.y));
});

test('reinforcement adapts to multiple hostiles without overwriting the guard slot', () => {
  const {home,away,task,launch} = fixture();
  task.mode = 'mine';
  expedition.observe(home,away);
  const guard = Game.creeps.guard = launch();
  guard.memory.role = 'expedition';
  guard.room = Game.rooms[away.name] = away;
  Game.time++;
  away.objects[FIND_HOSTILE_CREEPS] = [{},{}];
  task.paused = 'outpost under attack';
  const backup = expedition.plan(home);
  assert.equal(backup.memory.job,'backup');
  assert.equal(backup.body.filter(p=>p===RANGED_ATTACK).length,2);
  task.backup = Game.time;
  assert.equal(expedition.plan(home),null);
  assert.notEqual(task.backup,task.guard);
});

test('outpost loss waits for a fresh survey and permits only one automatic recovery', () => {
  for (const safe of [true,false]) {
    const {home,away,task} = fixture();
    task.mode = 'mine';
    task.guard = Game.time-20;
    expedition.observe(home,away);
    assert.equal(expedition.plan(home),null);
    assert.equal(task.paused,'guard lost');
    Game.time += 150;
    const survey = expedition.plan(home);
    assert.equal(survey.memory.job,'survey');
    task.survey = Game.time;
    Game.rooms[away.name] = away;
    if (!safe) away.objects[FIND_HOSTILE_CREEPS] = [{}];
    expedition.run({memory:{...survey.memory,home:home.name},room:away,moveTo(){}});
    if (safe) {
      assert.equal(expedition.plan(home).memory.job,'guard');
      task.guard = Game.time;
      Game.time+=200;
      assert.equal(expedition.plan(home),null);
      assert.equal(task.paused,'guard lost');
    } else {
      assert.equal(task.paused,'unsafe destination');
      assert.equal(expedition.plan(home),null);
    }
  }
});

test('recent danger can outweigh a second source in settlement rankings', () => {
  const {home,away} = fixture();
  Game.map.describeExits=()=>({1:away.name,3:'W2N1'});
  const report = expedition.observe(home,away);
  home.memory.neighbors.W2N1 = {...report,sources:['a','b'],lastDanger:Game.time-1};
  assert.equal(expedition.recommend(home),away.name);
  delete home.memory.neighbors.W2N1.lastDanger;
  assert.equal(expedition.recommend(home),'W2N1');
});

const empire = require('../src/empire');
test('terrain preview closes a ring except at natural walls and shields critical buildings', () => {
  const {home} = fixture();
  const spawn = {structureType:'spawn',pos:{x:25,y:25,getRangeTo:()=>0}};
  home.objects[FIND_MY_STRUCTURES] = [spawn];
  home.getTerrain = ()=>({get:x=>x===21 ? TERRAIN_MASK_WALL : 0});
  const preview = empire.perimeter(home,spawn);
  assert.equal(preview.perimeter.radius,4);
  assert.equal(preview.perimeter.ring.length,23);
  assert.deepEqual(preview.shields,[[25,25]]);
});

test('shared inventory and market observations use read-only APIs', () => {
  const {home,away} = fixture();
  global.Memory={};
  away.controller.my = true;
  Game.rooms[away.name] = away;
  home.storage = {store:{energy:1000}};
  away.terminal = {store:{energy:400,H:500}};
  const prices = Array.from({length:8},(_,i)=>({date:'2026-12-0'+(i+1),avgPrice:i===7?1.2:1,volume:10}));
  Game.market = {getHistory:()=>prices};
  empire.run();
  assert.deepEqual(Memory.empire.totals,{energy:1400,H:500});
  assert.equal(Memory.empire.energy.review,'review sale');
  assert.equal(empire.market(prices.slice(1)),null);
});
