const test=require('node:test');
const assert=require('node:assert/strict');
const {draw}=require('../src/objectiveVisuals');
function fixture(bucket=9000) {
  const calls=[];
  class Visual {
    poly(...a){calls.push(['poly',...a]);}
    rect(...a){calls.push(['rect',...a]);}
    circle(...a){calls.push(['circle',...a]);}
    line(...a){calls.push(['line',...a]);}
    text(...a){calls.push(['text',...a]);}
  }
  const room={name:'W1N1',controller:{my:true}};
  const creep={room,pos:{x:10,y:10,roomName:room.name},memory:{role:'builder',
    __dashboardAction:{tick:42,action:'travel',detail:'build',targetId:'site'}}};
  const target={pos:{x:15,y:15,roomName:room.name}};
  const game={time:42,creeps:{one:creep},cpu:{limit:20,bucket,getUsed:()=>1},getObjectById:()=>target};
  return {game,Visual,calls,creep,target};
}
test('fresh intent renders arrow, target and purpose without mutating memory',()=>{
  const f=fixture(), before=JSON.stringify(f.creep.memory);
  assert.equal(draw(f.game,f.Visual),0);
  assert.equal(f.calls.filter(c=>c[0]==='line').length,4);
  assert.equal(f.calls.filter(c=>c[0]==='poly').length,1);
  assert.ok(f.calls.some(c=>c[0]==='text' && c[1]==='B'));
  assert.ok(!f.calls.some(c=>c[0]==='text' && c[1]==='travel: build'));
  assert.equal(JSON.stringify(f.creep.memory),before);
});
test('stale and cross-room targets do not draw arrows',()=>{
  const f=fixture(); f.creep.memory.__dashboardAction.tick=41;
  draw(f.game,f.Visual); assert.equal(f.calls.length,1);
  f.calls.length=0; f.creep.memory.__dashboardAction.tick=42; f.target.pos.roomName='W2N2';
  draw(f.game,f.Visual); assert.ok(!f.calls.some(c=>c[0]==='line'));
});
test('CPU gates suppress or simplify visuals',()=>{
  const f=fixture(999); draw(f.game,f.Visual); assert.equal(f.calls.length,0);
  f.game.cpu.bucket=2000; draw(f.game,f.Visual);
  assert.ok(!f.calls.some(c=>c[0]==='text' && c[1]==='travel: build'));
  f.calls.length=0; f.game.cpu.getUsed=()=>17; draw(f.game,f.Visual);
  assert.equal(f.calls.length,0);
});

test('selected construction objective shows actual completion',()=>{
  const f=fixture(); f.target.progress=65; f.target.progressTotal=100;
  draw(f.game,f.Visual);
  assert.ok(f.calls.some(c=>c[0]==='text' && c[1]==='BUILD 65%'));
});
test('fresh logistics observations render without changing samples',()=>{
  const f=fixture();
  const sample={tick:42,logistics:{droppedPiles:[{x:12,y:12,amount:150}]},sourceStocks:[{containers:[{id:'site',energy:95,capacity:100}]}]};
  f.game.rooms={W1N1:{memory:{economy:{samples:[sample]}}}};
  const before=JSON.stringify(sample);
  draw(f.game,f.Visual);
  assert.ok(f.calls.some(c=>c[0]==='text' && c[1]==='E 150'));
  assert.ok(f.calls.some(c=>c[0]==='text' && c[1]==='FULL'));
  assert.equal(JSON.stringify(sample),before);
});

test('defensive overlay shows active objective and ledger, respects opacity and CPU',()=>{
 const f=fixture();
 const room=f.creep.room;
 room.controller.level=3;
 room.fortBands=require('../src/defensivePolicy').repairBands(3,'surplus');
 f.game.creeps={};
 room.fortDefenses=[{id:'wall',hits:65000,hitsMax:1000000,pos:{x:20,y:20}},
  {id:'rampart',hits:30000,hitsMax:1000000,pos:{x:22,y:20}}];
 room.memory={defensiveObjective:{id:'wall',tier:'routine',goal:100000},defensiveBudget:{enabled:true,balance:20,spent:10}};
 f.game.rooms={W1N1:room};
 const before=JSON.stringify(room.memory);
 draw(f.game,f.Visual,{mode:'full',opacity:0.5,overlays:{defense:0.5,hud:false,legend:false,energy:false,alerts:false}});
 const bars=f.calls.filter(c=>c[0]==='line');
 assert.deepEqual(bars.map(c=>[c[5].width,c[5].opacity]),[[0.12,0.25],[0.08,0.25]]);
 assert.ok(Math.abs(bars[0][3]-bars[0][1]-0.84*0.65)<1e-8);
 assert.equal(f.calls.filter(c=>c[0]==='text').length,1);
 assert.ok(!f.calls.some(c=>c[0]==='rect'));
 assert.ok(f.calls.some(c=>c[0]==='text'&&c[1]==='Defense E: 20 | spent: 10'));
 assert.equal(JSON.stringify(room.memory),before);
 f.calls.length=0;
 draw(f.game,f.Visual,{mode:'full',opacity:0.5,overlays:{defense:false,hud:false,legend:false,energy:false,alerts:false}});
 assert.equal(f.calls.length,0);
 f.calls.length=0;f.game.cpu.bucket=999;
 draw(f.game,f.Visual);assert.equal(f.calls.length,0);
});

test('workforce overlay shows post-turnover coverage and measured activation with visibility gates',()=>{
  const f=fixture();
  const sample={tick:42,workforceDemand:{miners:{sources:[{activeWork:2,spawningWork:3,requiredWork:5}]},
    haulers:{activeCarry:7,spawningCarry:1,nearReplacementCarry:8,requiredCarry:15}}};
  const memory={economy:{samples:[sample]},spawnRefills:[{tick:10,role:'hauler',activeAfter:25}]};
  f.game.rooms={W1N1:{memory}};
  function read(mode='full',workforce=true){
    f.calls.length=0;
    draw(f.game,f.Visual,{mode,opacity:0.6,overlays:{workforce}});
    return f.calls.find(c=>c[0]==='text' && c[1].startsWith('WORK '));
  }
  const line=read('full',0.5);
  assert.match(line[1],/WORK 5\/5.*CARRY 8\/15.*hauler active \+25t/);
  assert.equal(line[4].opacity,0.3);
  sample.workforceDemand.haulers.requiredCarry=null;
  delete memory.spawnRefills[0].activeAfter;
  assert.match(read()[1],/CARRY 8\/\?.*requested/);
  assert.equal(read('standard'),undefined);
  assert.equal(read('full',false),undefined);
  f.game.cpu.bucket=4000;
  assert.equal(read(),undefined);
  f.game.cpu.bucket=9000;
  f.game.time=143;
  assert.equal(read(),undefined);
});

test('HUD shows live room data, respects visibility and does not mutate memory',()=>{
 const f=fixture(),room=f.creep.room;
 Object.assign(room,{controller:{my:true,level:3,progress:50,progressTotal:100},energyAvailable:800,energyCapacityAvailable:800,memory:{}});
 f.game.rooms={W1N1:room};const before=JSON.stringify(room.memory);
 draw(f.game,f.Visual);
 assert.ok(f.calls.some(c=>c[0]==='text'&&c[1]==='Controller 50%'));
 assert.ok(f.calls.some(c=>c[0]==='rect'&&c[5].opacity===0.95));
 assert.equal(JSON.stringify(room.memory),before);
 f.calls.length=0;draw(f.game,f.Visual,{mode:'full',opacity:0.95,overlays:{hud:false,legend:false,energy:false,alerts:false}});
 assert.ok(!f.calls.some(c=>c[0]==='text'&&c[1]==='Controller 50%'));
});

test('crowded workers share target indicator and compact symbols',()=>{
 const f=fixture();f.game.creeps.two={...f.creep,pos:{...f.creep.pos,x:14}};
 draw(f.game,f.Visual);
 assert.equal(f.calls.filter(c=>c[0]==='circle'&&c[1]===15&&c[2]===15).length,1);
 assert.ok(f.calls.some(c=>c[0]==='text'&&c[1]==='2'));
 assert.equal(f.calls.filter(c=>c[0]==='text'&&c[1]==='B ×2').length,1);
 assert.equal(f.calls.filter(c=>c[0]==='poly').length,1);
});

test('task curves have prominent solid strokes and eight segments',()=>{
 const f=fixture();draw(f.game,f.Visual);
 const curve=f.calls.find(c=>c[0]==='poly');
 assert.equal(curve[1].length,9);assert.equal(curve[2].strokeWidth,0.12);
 assert.equal(curve[2].lineStyle,'solid');assert.ok(curve[2].opacity>0.9);
});

test('adaptive chevrons are capped and simplify under low CPU bucket',()=>{
 const f=fixture();f.target.pos.x=45;f.target.pos.y=45;
 draw(f.game,f.Visual);assert.equal(f.calls.filter(c=>c[0]==='line').length,12);
 f.calls.length=0;f.game.cpu.bucket=4000;draw(f.game,f.Visual);
 assert.equal(f.calls.filter(c=>c[0]==='line').length,2);
 f.calls.length=0;f.game.cpu.bucket=9000;f.target.pos.x=12;f.target.pos.y=10;
 draw(f.game,f.Visual);assert.equal(f.calls.filter(c=>c[0]==='line').length,2);
});

test('cached movement paths never render alongside task connections',()=>{
 const f=fixture();f.creep.memory._move={room:'W1N1',dest:{room:'W1N1',x:15,y:15},path:'101044444'};
 const prior=global.Room;let decoded=0;
 global.Room={deserializePath(){decoded++;return [{x:10,y:10},{x:11,y:11}];}};
 try{draw(f.game,f.Visual,{mode:'full',opacity:0.95,overlays:{paths:1}});
 assert.equal(decoded,0);assert.equal(f.calls.filter(c=>c[0]==='poly').length,1);
 }finally{if(prior===undefined)delete global.Room;else global.Room=prior;}
});

test('workforce legend uses role colours and local counts',()=>{
 const f=fixture();f.creep.room.controller.level=3;f.game.rooms={W1N1:f.creep.room};
 draw(f.game,f.Visual,{mode:'full',opacity:0.95,overlays:{hud:false}});
 assert.ok(f.calls.some(c=>c[0]==='text'&&c[1]==='build'));
 assert.ok(f.calls.some(c=>c[0]==='text'&&c[1]==='Workers'&&c[4].color==='#ff985b'));
 assert.ok(f.calls.some(c=>c[0]==='text'&&c[1]==='1'&&c[2]===10.1));
 f.calls.length=0;draw(f.game,f.Visual,{mode:'full',opacity:0.95,overlays:{legend:false,hud:false}});
 assert.ok(!f.calls.some(c=>c[0]==='text'&&c[1]==='WORKFORCE'));
});

test('idle workers are conspicuous and hauler standby is distinct from stale activity',()=>{
 const f=fixture();f.creep.room.controller.level=3;f.game.rooms={W1N1:f.creep.room};
 f.creep.memory.__dashboardAction={tick:42,action:'idle'};
 f.game.creeps.h={...f.creep,pos:{...f.creep.pos,x:12},memory:{role:'hauler',__dashboardAction:{tick:42,action:'idle'}}};
 f.game.creeps.stale={...f.creep,memory:{role:'worker',__dashboardAction:{tick:41,action:'idle'}}};
 draw(f.game,f.Visual,{mode:'full',opacity:0.95,overlays:{hud:false}});
 for(const label of ['IDLE','STBY','IDLE workers','Hauler standby','Unreported'])assert.ok(f.calls.some(c=>c[0]==='text'&&c[1]===label),label);
 assert.equal(f.calls.find(c=>c[0]==='text'&&c[1]==='IDLE')[4].color,'#ffcf54');
 assert.equal(f.calls.filter(c=>c[0]==='text'&&c[1]==='×').length,1);
});

test('essential HUD precedes task curves when CPU is constrained',()=>{
 const f=fixture();f.creep.room.controller.level=3;f.game.rooms={W1N1:f.creep.room};
 f.game.cpu.getUsed=()=>1+f.calls.length*0.025;
 draw(f.game,f.Visual);
 assert.ok(f.calls.some(c=>c[0]==='text'&&c[1].startsWith('Controller ')));
 assert.ok(f.calls.findIndex(c=>c[0]==='text'&&c[1].startsWith('Controller '))<f.calls.length);
 assert.equal(f.calls.filter(c=>c[0]==='poly').length,0);
});

test('separate task cells retain individual connections',()=>{
 const f=fixture();f.game.creeps.two={...f.creep,pos:{...f.creep.pos,x:20}};
 draw(f.game,f.Visual);assert.equal(f.calls.filter(c=>c[0]==='poly').length,2);
});

test('energy panel distinguishes recorded estimates, budgets and missing expenditure',()=>{
 const f=fixture();f.creep.room.controller.level=3;f.game.rooms={W1N1:f.creep.room};
 f.creep.room.memory={controllerUpgradeBudget:{tick:42,spent:5,budget:8}};
 f.creep.memory.__dashboardAction={tick:42,action:'harvest',energyAmount:10};
 draw(f.game,f.Visual,{mode:'full',opacity:0.95,overlays:{hud:false,legend:false}});
 for(const label of ['Harvest est. 10','Upgrade spent 5','Upgrade budget 8','Defense spent --','Spawn / build / repair: --'])assert.ok(f.calls.some(c=>c[0]==='text'&&c[1]===label),label);
});
