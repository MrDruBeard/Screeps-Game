const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {spawnSync}=require('node:child_process');
const html=fs.readFileSync(path.join(__dirname,'../dashboard/public/index.html'),'utf8');
const script=html.split('<script type="module">')[1].split('</script>')[0];
const slice=(a,b)=>{const start=script.indexOf(a);assert.ok(start>=0,a);const end=script.indexOf(b,start+1);assert.ok(end>start,b);return script.slice(start,end)};
test('Command Centre opens directly on one island canvas and no legacy model loader remains',()=>{
 const result=spawnSync(process.execPath,['--input-type=module','--check'],{input:script,encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
 assert.equal(html.match(/id="map"/g).length,1);
 assert.doesNotMatch(html,/GLTFLoader|world3d-legend|iso-scene-card|\.glb\b|<svg[^>]+room-map/);
 for(const word of ['Welcome to SquishyAJ','Command Centre','id="latest"','id="roadCount"','AI Insights','North Star','./north-star.md'])assert.ok(html.includes(word),word);
 assert.doesNotMatch(html,/setVisitor|modeSwitch|class="visitor"|id="tourBar"/);
 assert.deepEqual([...html.matchAll(/role="tab"[^>]+aria-controls="(.*?)">([^<]+)/g)].map(m=>m.slice(1)),[['commandMap','Map'],['intel','AI Insights']]);
 assert.equal((html.match(/role="tabpanel"/g)||[]).length,2);
 for(const panel of ['perimeter','operations','goals'])assert.ok(script.includes('class="fold" id="'+panel+'"'));
 assert.match(script,/window\.loadPerimeter\(\)/);
 assert.ok(script.includes('room.fortification')&&script.includes('room.defense'));
 assert.ok(!html.includes('href="./efficiency.html"'));
 assert.match(script,/%tabs\.length/);
});
test('the two exclusive map overlays are instanced below moving workers',()=>{
 assert.match(script,/m.visible=i===mode-1/);
 assert.match(script,/p.x-24.5,\.2,p.y-24.5/);
 assert.match(script,/transparent:true,opacity:\.86,depthWrite:false/);
 assert.match(script,/g\.rotation\.y=p.heading/);
 assert.match(script,/p.cargoEnergy\+'\/'\+p.cargoCapacity/);
 assert.match(script,/actionNames\[p.action\]/);
 assert.match(script,/m.position.set\(g.position.x.*Math.sin\(f\*Math.PI\)/)
});
test('construction uses partial structure geometry and progress rails before completion',()=>{
 const draw=vm.runInNewContext(slice('function architecture(','function nessie(')+';architecture');
 function render(p,building){
 const parts=[];draw(0,(...a)=>parts.push(a),{structures:building?[]:[p],sites:building?[p]:[],sources:[],minerals:[]});return parts}
 const types=vm.runInNewContext(slice('const buildable=', 'const natural=')+';buildable');
 assert.equal(types.length,16);
 for(const type of types){const p={x:18,y:20,type,progressTotal:100,progress:50};
 const site=render(p,true),final=render(p,false);
 assert.ok(final.length>1,type);assert.notDeepEqual(site,final);
 assert.ok(site.some(a=>a[0]==='glowbox'&&a[5]===.4),type)}
 assert.match(script,/p.progressTotal\?Math.floor/);
});
test('Nessie depends on relative capacity and more than half a load',()=>{
 const pick=vm.runInNewContext(slice('function biggestHauler','function nessie(')+';haulerModel');
 for(const [cap,load,max,key] of [[200,200,200,'hauler'],[250,250,300,'hauler'],[250,125,250,'hauler'],[250,126,250,'nessie'],[300,300,300,'nessie'],[null,null,250,'hauler']])
 assert.equal(pick({role:'hauler',cargoCapacity:cap,cargoEnergy:load},max),key)
});
test('family links accept only bounded IDs, names and known jobs and render nicknames as text',()=>{
 const read=vm.runInNewContext(slice('function readBook','try{readBook')+';readBook',{jobs:{miner:1}});
 const out=new Map();read([['abc',' Moss ','miner'],['xx','x'.repeat(25),'miner'],['/bad','O','miner'],['abc2','No','__proto__']],out);
 assert.equal(out.size,1);assert.equal(out.get('abc')[0],'Moss');assert.match(script,/textContent=displayName/);assert.match(script,/localStorage.setItem\(collectionKey/)
});
test('technical view retains decision context, diagnostics, error coverage and interactive energy chart',()=>{
 for(const phrase of ['0.35%','2 qualifying snapshots','within 2 tiles','3 new sites per 500 ticks','8 pending globally','ScreepsAnalytics.analyzeRoom','ScreepsAnalytics.diagnoseRoom','telemetryErrors','energyPlot','storeBalance','decisionTiles','Number.isFinite(x[key])','missingTicks','haulerIdle','roadRecords'])assert.ok(script.includes(phrase),phrase);
});
test('automatic gap skipping changes playback only and never interpolates across missing ticks',()=>{
 const env={frames:[{tick:1,time:0},{tick:2,time:1000},{tick:7,time:6000},{tick:8,time:7000}],clockTime:2500,last:0,playing:false,endTime:7000,gaps:[[1000,6000]],visitor:false,syncLayout(){},stamp:String,fmt:String,$:()=>({value:1,checked:true})};
 vm.runInNewContext(slice('function locateTime','function replayUI')+slice('function timelineStep','const canvas=')+';timelineStep(100)',env);
 assert.equal(env.clockTime,2500);assert.equal(env.inGap,true);
 env.playing=true;vm.runInNewContext('timelineStep(100)',env);assert.equal(env.clockTime,6100);assert.equal(env.inGap,false)
});

test('latest restores the snapshot roads after browsing an older layout',()=>{
 const road={type:'road',x:1,y:2};
 const fields={layoutTime:{},roadCount:{},theme:{selectedIndex:0}};
 const env={frames:[{tick:100},{tick:200}],layouts:[{tick:90,structures:[],sites:[]}],
   snapshotLayout:{tick:190,structures:[road],sites:[]},activeLayout:null,
   w:{sources:[],minerals:[]},occupied:new Set(),targets:[],fmt:String,
   $:id=>fields[id],landscape(){}};
 const sync=vm.runInNewContext(slice('function syncLayout','function timelineStep')+';syncLayout',env);
 sync(200);
 assert.equal(env.w.structures[0],road);
 sync(100);
 assert.equal(fields.roadCount.textContent,'0 roads');
 sync(200);
 assert.equal(fields.roadCount.textContent,'1 road');
 assert.equal(fields.layoutTime.textContent,'190');
 assert.equal(env.targets[0],road);
});

function gestureMap(){
 const canvas={setPointerCapture(){},getBoundingClientRect:()=>({left:10,top:20}),closest:()=>null};
 const stage={addEventListener(name,fn){this[name]=fn}};
 const env={canvas,stage,width:400,height:300,angle:0,tilt:Math.PI/2,zoom:1,scale:10,cx:0,cz:0,drag:null};
 vm.runInNewContext('function view(){scale=zoom*10}\n'+slice('const contacts=new Map()', 'function inspect()'),env);
 env.fire=(kind,id,x,y=170,target=canvas)=>{
  const e={pointerId:id,clientX:x,clientY:y,pointerType:'touch',target};
  if(kind==='down')stage.pointerdown(e);
  else canvas['on'+kind](e);
 };
 return env;
}

test('pinch anchors the ground under the midpoint and supports two-finger pan',()=>{
 const g=gestureMap();
 g.fire('down',1,210);g.fire('down',2,310);
 g.fire('pointermove',2,410);
 assert.equal(g.zoom,2);
 assert.equal(g.cx,0);
 g.fire('pointermove',1,160);
 g.fire('pointermove',2,360);
 assert.equal(g.zoom,2);
 assert.ok(Math.abs(g.cx-2.5)<1e-8);
 assert.equal(g.angle,0);
 g.fire('pointermove',2,2000);
 assert.equal(g.zoom,7);
 g.fire('pointermove',2,161);
 assert.equal(g.zoom,.7);
});

test('pinch release cannot inspect a tile and cancellation does not trap the next drag',()=>{
 const g=gestureMap();
 g.fire('down',1,150);g.fire('down',2,250);
 g.fire('pointerup',1,150);
 g.fire('lostpointercapture',1,150);
 g.fire('pointerup',2,250);
 assert.equal(g.drag,null);
 g.fire('down',3,150);g.fire('down',4,250);
 g.fire('pointercancel',3,150);g.fire('lostpointercapture',4,250);
 g.fire('down',5,150);g.fire('pointermove',5,200);
 assert.ok(Math.abs(g.angle+.35)<1e-8);
 assert.equal(g.zoom,1);
});

test('worker label taps inspect once and a pinch over labels suppresses taps',()=>{
 const g=gestureMap();
 let taps=0;
 const badge={closest:()=>badge,click:()=>taps++};
 g.fire('down',1,150,170,badge);g.fire('pointerup',1,150);
 assert.equal(taps,1);
 g.fire('down',2,150,170,badge);g.fire('down',3,250);
 g.fire('pointermove',3,350);
 g.fire('pointerup',3,350);g.fire('pointerup',2,150);
 assert.equal(g.zoom,2);
 assert.equal(taps,1);
});
