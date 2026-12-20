'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {plan}=require('../scripts/perimeter');
const tile=(x,y,type)=>({x,y,type});
const index=({x,y})=>y*50+x;
function layout() {
  return {terrainMap:'0'.repeat(2500),controller:tile(24,26),sources:[tile(20,25)],
    creeps:[tile(26,25)],structures:[tile(25,25,'spawn'),tile(23,25,'road')],
    sites:[tile(24,24,'extension')]};
}
// Independent eight-way reachability check from a worker.
function reachesEdge(l,p,open=[]) {
  const blocked=new Set(p.stages.flat().concat(p.retained).map(index));
  for(const g of open) blocked.delete(index(g));
  for(const s of [...l.structures,...l.sites,...l.sources,l.controller])
    if(s.type!=='road') blocked.add(index(s));
  const seen=new Set([index(l.creeps[0])]);
  for(const i of seen) {
    const x=i%50,y=Math.floor(i/50);
    if(x===0||x===49||y===0||y===49) return true;
    for(let dx=-1;dx<=1;dx++) for(let dy=-1;dy<=1;dy++) {
      const j=i+dx+50*dy;
      if(!blocked.has(j)&&l.terrainMap[j]!=='1') seen.add(j);
    }
  }
  return false;
}
test('closed to diagonals, each private gate preserves exit access',()=>{
  const l=layout(),p=plan(l);
  assert.equal(p.status,'proposal');
  assert.deepEqual(p,plan(l));
  assert.equal(p.stages[0].length,4);
  assert.equal(reachesEdge(l,p),false);
  for(const gate of p.stages[0]){
    assert.equal(gate.public,false);
    assert.equal(gate.type,'rampart');
    assert.equal(reachesEdge(l,p,[gate]),true);
  }
  const protectedSet=new Set([...l.structures,...l.sites,...l.creeps,l.controller,...l.sources].map(index));
  assert.ok(p.stages.flat().every(x=>!protectedSet.has(index(x))));
  assert.ok(p.buffer>0);
});
test('terrain saves walls, swamp stays traversable and no tile is duplicated',()=>{
  const l=layout(),orig=plan(l),map=l.terrainMap.split('');
  for(let y=0;y<50;y++) map[y*50+18]='1';
  map[25*50+23]='2';
  l.terrainMap=map.join('');
  const p=plan(l);
  assert.ok(p.stages[1].length<orig.stages[1].length);
  assert.equal(reachesEdge(l,p),false);
  const ids=p.stages.flat().map(index);
  assert.ok(ids.every(i=>map[i]!=='1'));
  assert.equal(ids.length,new Set(ids).size);
});
test('infrastructure and future expansion alter plan; worker movement does not change infrastructure key',()=>{
  const l=layout(),a=plan(l);
  l.creeps=[tile(26,26)];
  assert.equal(plan(l).fingerprint,a.fingerprint);
  l.sites.push(tile(27,26,'tower'));
  assert.notEqual(plan(l).fingerprint,a.fingerprint);
  const reserve=[tile(28,25)], p=plan(l,{reserve});
  assert.notEqual(p.fingerprint,plan(l).fingerprint);
  assert.ok(!p.stages.flat().some(s=>index(s)===index(reserve[0])));
});
test('no exits, unreachable worker, unsafe border or invalid input fail closed',()=>{
  const l=layout();
  l.terrainMap='1'.repeat(50)+'1' + '0'.repeat(48)+'1'+('1'+'0'.repeat(48)+'1').repeat(47)+'1'.repeat(50);
  assert.equal(plan(l).status,'blocked');
  l.terrainMap=('0'.repeat(30)+'1'+'0'.repeat(19)).repeat(50);
  l.creeps=[tile(34,23)];
  assert.equal(plan(l).status,'blocked');
  l.creeps=[tile(2,22)];
  assert.deepEqual(plan(l).batch,[]);
  assert.throws(()=>plan({...l,terrainMap:'0'}));
  assert.throws(()=>plan({...l,creeps:[tile(-1,0)]}));
});
test('advisory batch requires repeated surplus and available slots, access roads first',()=>{
  const l=layout();
  for(const options of [{},{surplusWindows:1,spareSites:10},{surplusWindows:3,spareSites:0}])
    assert.deepEqual(plan(l,options).batch,[]);
  const p=plan(l,{surplusWindows:2,spareSites:8});
  assert.equal(p.batch.length,3);
  assert.deepEqual(p.batch,p.accessRoads.slice(0,3));
  assert.equal(p.activationHold,true);
  assert.deepEqual(p.constructionOrder,[p.accessRoads,...p.stages]);
  assert.equal(plan(l,{surplusWindows:3,spareSites:1}).batch.length,1);
});
test('worker on natural wall fails closed even with surplus',()=>{
  const l=layout(), map=[...l.terrainMap];
  map[index(l.creeps[0])]='1';
  l.terrainMap=map.join('');
  const p=plan(l,{surplusWindows:2,spareSites:3});
  assert.equal(p.status,'blocked');
  assert.deepEqual(p.batch,[]);
});
test('any worker on wall blocks while swamp remains walkable',()=>{
  const l=layout(), map=[...l.terrainMap];
  l.creeps.push(tile(27,25));
  map[index(l.creeps[1])]='1'; l.terrainMap=map.join('');
  assert.equal(plan(l).reason,'worker on wall terrain');
  map[index(l.creeps[1])]='2'; l.terrainMap=map.join('');
  assert.equal(plan(l).status,'proposal');
});

const side=(p,d)=>({north:p.y===0,east:p.x===49,south:p.y===49,west:p.x===0})[d];
test('every useful direction has a distinct private gate and traversable road path',()=>{
  const l=layout(),p=plan(l,{reserve:[tile(27,27)]});
  assert.deepEqual(p.accessRoutes.map(r=>r.direction),['north','east','south','west']);
  const gates=new Set(p.stages[0].map(index)), walls=new Set(p.stages[1].map(index));
  const roads=new Set([...l.structures.filter(s=>s.type==='road'),...p.accessRoads].map(index));
  const obstacles=new Set([...l.structures.filter(s=>s.type!=='road'),...l.sites,...l.sources,l.controller,tile(27,27)].map(index));
  assert.equal(gates.size,4);
  for(const {direction,gate,path} of p.accessRoutes){
    assert.ok(gates.has(index(gate)));
    assert.equal(path.filter(q=>gates.has(index(q))).length,1);
    assert.ok(side(path.at(-1),direction));
    assert.ok(Math.max(Math.abs(path[0].x-25),Math.abs(path[0].y-25))===1);
    for(const [i,q] of path.entries()){
      assert.ok(!walls.has(index(q))&&!obstacles.has(index(q))&&l.terrainMap[index(q)]!=='1');
      if(i<path.length-1)assert.ok(roads.has(index(q)));
      if(i)assert.equal(Math.max(Math.abs(q.x-path[i-1].x),Math.abs(q.y-path[i-1].y)),1);
    }
    assert.ok(reachesEdge(l,p,[gate]));
  }
  assert.equal(new Set(p.accessRoads.map(index)).size,p.accessRoads.length);
  assert.ok(p.accessRoads.every(q=>q.x>0&&q.x<49&&q.y>0&&q.y<49));
});
test('only reachable exit directions are required',()=>{
  const l=layout(),terrain=Array(2500).fill('0');
  for(let i=0;i<2500;i++)if(i%50===0||i%50===49||Math.floor(i/50)===49)terrain[i]='1';
  l.terrainMap=terrain.join('');
  const p=plan(l);
  assert.equal(p.status,'proposal');
  assert.deepEqual(p.accessRoutes.map(r=>r.direction),['north']);
  assert.equal(p.stages[0].length,1);
  assert.equal(reachesEdge(l,p),false);
  assert.equal(reachesEdge(l,p,p.stages[0]),true);
});

test('natural walls beside the contour leave straight paved gate approaches',()=>{
  const l=layout(), terrain=[...l.terrainMap];
  for(let y=15;y<25;y++)terrain[y*50+17]='1';
  l.terrainMap=terrain.join('');
  const p=plan(l);
  assert.equal(p.status,'proposal');
  const roads=new Set([...p.accessRoads,...l.structures.filter(q=>q.type==='road')].map(index));
  const walls=new Set([...p.stages[1],...p.retained].map(index));
  assert.equal(p.accessRoutes.length,4);
  for(const {gate,path} of p.accessRoutes){
    const k=path.findIndex(q=>index(q)===index(gate));
    assert.ok(k>0&&k<path.length-1);
    for(const axis of ['x','y'])assert.equal(path[k-1][axis]+path[k+1][axis],2*gate[axis]);
    for(const q of path.slice(0,-1)){
      assert.notEqual(terrain[index(q)],'1');
      assert.ok(roads.has(index(q))&&!walls.has(index(q)));
    }
    assert.ok(reachesEdge(l,p,[gate]));
  }
});

test('exit bands close diagonal access without building along sealed sides',()=>{
  const l=layout();
  l.terrainMap=Array.from({length:2500},(_,i)=>{
    const x=i%50,y=Math.floor(i/50);
    return y===0||y===49||((x===0||x===49)&&(y<22||y>27))?'1':'0';
  }).join('');
  const p=plan(l);
  assert.ok(p.depth>=2);
  assert.equal(reachesEdge(l,p),false);
  assert.deepEqual(p.accessRoutes.map(r=>r.direction),['east','west']);
  for(const g of p.stages[0])assert.ok(reachesEdge(l,p,[g]));
  for(const q of p.stages.flat()){
    assert.ok(q.y>15&&q.y<34);
    assert.ok(q.x>0&&q.x<49);
    if(q.x===1||q.x===48)assert.ok(q.y<21||q.y>28);
  }
});
