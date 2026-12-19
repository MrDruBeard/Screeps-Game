const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const html = require('node:fs').readFileSync(require('node:path').join(__dirname,'../dashboard/public/index.html'),'utf8');
const panel = vm.runInNewContext('('+html.slice(html.indexOf('function flowPanels('),html.indexOf('function insights()'))+')');
test('legacy archives remain usable and the insights page mounts the reports',()=>{
  assert.equal(panel({}),'');
  assert.ok(html.includes('${flowPanels(room)}'));
});
test('source panel separates net stock and estimates and never borrows older comparisons',()=>{
  const flow={version:1,tick:200,stocks:[{id:'a',energy:0,nearbyDrops:0,containers:[{energy:100,capacity:100}]}],
    windows:[{end:200,observedTicks:99,sources:[{id:'a',comparable:true,stockDelta:20,regenerationPossible:true,harvestEstimate:null}]}]};
  const out=panel({energyFlow:flow});
  assert.match(out,/99 \/ 100/);
  assert.match(out,/Estimated harvest <b>—/);
  assert.match(out,/Regeneration may/);
  assert.match(out,/0 energy at source/);
  flow.tick=300;
  assert.match(panel({energyFlow:flow}),/Waiting for comparable/);
});
test('role summaries keep missing coverage and neutralize injected markup',()=>{
  const out=panel({workReport:{version:1,observedTicks:9,missingTicks:1,end:10,
    roles:[{role:'<img src=x>',observations:9,reasons:{noDeliveryTarget:4,unknown:5}}]}});
  assert.doesNotMatch(out,/<img/);
  assert.match(out,/4 no delivery target/);
  assert.match(out,/1 missing/);
});

test('turnover scenario separates unknown waits from observed zero',()=>{
 const forecast={version:1,carry:{availableNow:15,afterTurnover:10},loadedWaitShare:null};
 assert.match(panel({workforceForecast:forecast}),/target · unknown/);
 forecast.loadedWaitShare=0;
 assert.match(panel({workforceForecast:forecast}),/target · 0.0%/);
});

test('journeys and surplus use evidence labels and handle incomplete cycles',()=>{
 const out=panel({haulJourneys:{version:1,routes:[]},surplusReview:{version:1,review:'trial-upgrader-work',backlog:0}});
 assert.match(out,/No complete pickup/);
 assert.match(out,/one additional upgrader WORK/);
 assert.match(out,/No spawn orders/);
});
