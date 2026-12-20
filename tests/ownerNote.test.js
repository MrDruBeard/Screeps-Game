const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const html = require('node:fs').readFileSync(__dirname+'/../dashboard/public/index.html','utf8');
const note = vm.runInNewContext(html.slice(html.indexOf('async function ownerNote'),html.indexOf("if($('ownerNote'))ownerNote(fetch)"))+'\nownerNote',{AbortSignal});
const gist = {owner:{id:370049829},public:true,id:'abcdef123456',files:{'squishyaj-command-centre.txt':{content:'Hello'}}};
const request = (...responses)=>async()=>({ok:true,json:async()=>responses.shift()});
test('public note requires matching owner on both GitHub responses',async()=>{
  const other={...gist,owner:{id:1,login:'MrDruBeard'}};
  assert.equal(await note(request([other,{...gist,public:false}])),'No public note yet.');
  await assert.rejects(note(request([gist],other)),/Unverified/);
  assert.equal(await note(request([gist],gist)),'Hello');
  assert.ok(html.includes("$('ownerNote').textContent=note"));
});
