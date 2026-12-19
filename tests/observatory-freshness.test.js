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
