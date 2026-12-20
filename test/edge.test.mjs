import test from 'node:test';
import assert from 'node:assert/strict';
import {createEdge} from '../worker/edge.mjs';
import {renderVerified} from '../worker/private-report.mjs';

const issuer='https://example.cloudflareaccess.com';
const origin='https://screeps-bridge.squishyaj.workers.dev';
const email='owner@example.invalid';
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',
  modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const publicKey=await crypto.subtle.exportKey('jwk',pair.publicKey);
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
async function sign(overrides={}) {
  const now=Math.floor(Date.now()/1000);
  const input=encode({kid:'fixture',alg:'RS256'})+'.'+encode({type:'app',iss:issuer,
    aud:['report'],email,iat:now-5,exp:now+300,...overrides});
  const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,Buffer.from(input));
  return input+'.'+Buffer.from(signature).toString('base64url');
}
function setup() {
  let reads=0;
  const decisions=[];
  const env={ISSUER:issuer,AUDIENCE:'report',OWNER_EMAIL:email,
    LIMITER:{limit:async()=>({success:true})},
    AUDIT:{prepare:()=>({bind:(_,bit)=>({run:async()=>{
      decisions.push(bit);return {success:true,meta:{changes:1}};
    }})})},
    DIGEST_SOURCE:{fetch:async()=>{reads++;return Response.json({
      capturedAt:new Date().toISOString(),shard:'shard3',heartbeat:{tick:100,phase:'complete',consecutiveFailures:0},
      telemetryErrorCount:0,rooms:[{room:'W19N23',layoutTick:99,latestSampleTick:99,
        spawnEnergyAvailable:800,spawnEnergyCapacity:800,economicState:'surplus',
        regional:{observed:0,risky:0,frontier:0},towers:1,towerSites:[],roads:67}]});}}};
  const edge=createEdge(async url=>{
    assert.equal(url,issuer+'/cdn-cgi/access/certs');
    return Response.json({keys:[{...publicKey,kid:'fixture'}]});
  },renderVerified);
  return {env,decisions,reads:()=>reads,call:(token,path='/')=>edge.fetch(
    new Request(origin+path,{headers:{'Cf-Access-Jwt-Assertion':token}}),env)};
}
test('verified owner gets HTML and JSON with one digest and two audit entries',async()=>{
  const x=setup(),token=await sign();
  assert.match(await (await x.call(token)).text(),/67 roads/);
  assert.equal((await (await x.call(token,'/v1/report/W19N23')).json()).tick,100);
  assert.deepEqual(x.decisions,[1,1]);
  assert.equal(x.reads(),1);
  assert.equal((await x.call('fake')).status,403);
});
test('reject wrong identity, issuer, audience, time, type and invalid signature before data access',async()=>{
  const x=setup();
  for(const claims of [{email:'other'},{iss:'wrong'},{aud:['wrong']},{exp:0},{nbf:3e9},{type:'org'}])
    assert.equal((await x.call(await sign(claims))).status,403);
  assert.equal((await x.call((await sign()).replace(/\.[^.]+$/,'.AAAA'))).status,403);
  assert.deepEqual(x.decisions,Array(7).fill(0));
  assert.equal(x.reads(),0);
});
test('missing audit and quota failures block access',async()=>{
  const x=setup(),token=await sign();
  delete x.env.AUDIT;
  assert.equal((await x.call(token)).status,503);
  x.env.LIMITER.limit=async()=>({success:false});
  assert.equal((await x.call(token)).status,429);
  delete x.env.LIMITER;
  assert.equal((await x.call(token)).status,503);
  assert.equal(x.reads(),0);
});
