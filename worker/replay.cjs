'use strict';
const {Miniflare} = require('miniflare');
const assert = require('node:assert/strict');
const path = require('node:path');
const {archive} = require('../scripts/read-bridge');
async function run(sha) {
  const digest = archive(sha)();
  const room = JSON.parse(digest).rooms[0].room;
  let allow=false;
  const mf = new Miniflare({
    host:'127.0.0.1', port:0, compatibilityDate:'2025-04-01',
    modulesRoot:path.resolve(__dirname,'..'),
    modules:[
      {type:'ESModule',path:path.join(__dirname,'index.mjs')},
      {type:'CommonJS',path:path.resolve(__dirname,'../scripts/bridge-core.js')}
    ],
    bindings:{LOCAL_REPLAY:'enabled',DIGEST:digest},
    serviceBindings:{AUTH:()=>new Response(null,{status:allow?204:403})},
    outboundService:()=>new Response(null,{status:403})
  });
  try {
    const get=route=>mf.dispatchFetch('http://localhost/v1/'+route);
    assert.equal((await get('health')).status,403);
    allow=true;
    assert.equal((await get('health?raw=true')).status,400);
    assert.equal((await get('command')).status,400);
    assert.equal((await mf.dispatchFetch('http://localhost/v1/health',{method:'POST'})).status,405);
    const times=[];
    for(let i=0;i<30;i++) {
      const start=performance.now();
      const response=await get('room/'+room);
      assert.equal(response.status,200);
      const data=await response.json();
      assert.equal(data.room,room);
      assert.equal(data.tick,JSON.parse(digest).heartbeat.tick);
      times.push(performance.now()-start);
    }
    times.sort((a,b)=>a-b);
    console.log({sha,requests:times.length,p50ms:times[14],p95ms:times[28]});
  } finally { await mf.dispose(); }
}
run(process.argv[2]).catch(()=>{console.error('Local replay failed');process.exitCode=1;});
