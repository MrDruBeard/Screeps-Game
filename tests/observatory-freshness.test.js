'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../dashboard/public/index.html'), 'utf8');
const source = html.slice(html.indexOf('function compatibleSnapshot('), html.indexOf('let data=archive;'));
const current = { capturedAt:'2026-12-19T14:38:02.979Z' };
const next = { capturedAt:'2026-12-19T14:44:28.411Z', shard:'shard3', rooms:[{
  room:'W19N23', layout:{ terrainMap:'0'.repeat(2500), structures:[], creepFrames:[{tick:10}] },
  economyHistory:[{}], controller:{}, workforce:{ roles:{} }, logistics:{}, traffic:{ tiles:[] }
}] };
const filename = 'backups/2026-12-19T14-44-28-411Z-50500462780.summary.json';
const head = { sha:'a'.repeat(40), files:[{filename:'backups/private.json.gz.enc'}, {filename}] };

function fixture(...responses) {
  const urls = [];
  const check = vm.runInNewContext(source+'\nnewerSnapshot', { AbortSignal, fetch:async (url, options) => {
    urls.push(url);
    assert.equal(options.cache, 'no-store');
    const body = responses.shift();
    return { ok:!!body, json:async () => body };
  } });
  return { check, urls };
}

test('pin the readable summary to the telemetry commit and skip repeat downloads', async () => {
  const { check, urls } = fixture(head,next,head);
  assert.equal(await check(current), next);
  assert.equal(urls[1], 'https://raw.githubusercontent.com/MrDruBeard/Screeps-Game/'+head.sha+'/'+filename);
  assert.equal(await check(next), null);
  assert.equal(urls.length,3);
});

test('fail closed on a missing summary, request error or incompatible room', async () => {
  for (const {check} of [fixture(null), fixture({...head,files:head.files.slice(0,1)}),
    fixture(head,null), fixture(head,{...next, rooms:[]})]) await assert.rejects(check(current));
});

test('open the latest tick paused and retain explicit rewind and refresh controls', () => {
  assert.match(html,/let clockTime=endTime/);
  assert.match(html,/playing=false,frame=locateTime/);
  assert.match(html,/setInterval\(\(\)=>checkSnapshot\(\),300000\)/);
  assert.match(html,/clockTime<endTime\|\|\$\('commandMap'\).hidden/);
});

test('eight-hour slider advances on wall time, preserving a valid historical cursor', () => {
  const hour = 3600000;
  const fields = { range:{style:{}}, play:{}, jump:{}, watch:{}, period:{} };
  const scope = { $:id=>fields[id], Date:{now:()=>scope.now}, now:10*hour,
    frames:[{time:0}], gaps:[[3*hour,4*hour]], stamp:String, endTime:9*hour,
    clockTime:3*hour, play:()=>{} };
  const roll = vm.runInNewContext(html.slice(html.indexOf('const replaySpan='),html.indexOf('let clockTime='))+'\nrollWindow',scope);
  roll();
  assert.equal(fields.range.min,2*hour);
  assert.equal(fields.range.max,10*hour);
  assert.equal(fields.range.value,3*hour);
  scope.now += 2*hour;
  roll();
  assert.equal(fields.range.min,4*hour);
  assert.equal(fields.range.value,4*hour);
  assert.equal(fields.range.max-fields.range.min,8*hour);
  assert.equal(fields.range.disabled,false);
  scope.now = 18*hour;
  roll();
  assert.equal(fields.range.disabled,true);
  assert.match(fields.period.textContent,/No recent recording/);
});

test('dense captures cannot push the start of the last eight hours out of the bundle', t => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'observatory-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const dst = path.join(dir,'bundle.gz');
  for (let i=0; i<=150; i++) {
    const row=structuredClone(next);
    row.capturedAt=new Date(Date.UTC(2026,11,19,0,i*4)).toISOString();
    const layout=row.rooms[0].layout;
    layout.tick=layout.creepFrames[0].tick=i;
    const file=row.capturedAt.replace(/[:.]/g,'-')+'-1.summary.json';
    fs.writeFileSync(path.join(dir,file),JSON.stringify(row));
  }
  require('node:child_process').execFileSync(process.execPath,
    [path.join(__dirname,'../dashboard/bundle.cjs'),dir,dst]);
  const {recordings}=JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(dst)));
  assert.ok(recordings.anchors.at(-1)[1]-recordings.anchors[0][1]>=8*3600000);
  assert.equal(recordings.frames.at(-1).tick,150);
});
