'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const html = fs.readFileSync(path.join(__dirname, '../dashboard/public/index.html'), 'utf8');

test('native 3D renderer module remains syntactically valid', () => {
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1].trim())
    .filter(source => source.includes('THREE.WebGLRenderer'));
  assert.equal(scripts.length, 1, 'expected the native 3D renderer module');
  const result = spawnSync(process.execPath, ['--check', '--input-type=module'], {
    input: scripts[0], encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr || '3D renderer module should parse');
});

test('3D overlay controls are exclusive but allow both layers off', () => {
  assert.ok(html.includes("activeOverlay=heatMesh?'heat':null"));
  assert.ok(html.includes("activeOverlay=activeOverlay==='heat'?null:'heat'"));
  assert.ok(html.includes("activeOverlay=activeOverlay==='decisions'?null:'decisions'"));
  assert.ok(html.includes("heatMesh.visible=activeOverlay==='heat'"));
  assert.ok(html.includes("decisionMesh.visible=activeOverlay==='decisions'"));
  assert.ok(html.includes('world3d-legend'));
});

test('3D creep labels include energy, capacity, role and current action', () => {
  assert.ok(html.includes('cargoEnergy:p[13],cargoCapacity:p[14],working:p[15]'));
  assert.ok(html.includes("const text=energy+'/'+capacity+'  '+role+'  '+decision"));
});

test('road construction sites retain their structure type and use a distinct 3D model', () => {
  assert.ok(html.includes('siteType:p.type'));
  assert.ok(html.includes("p.type==='site'&&p.siteType==='road'"));
  assert.ok(html.includes("if(p.type==='road')"));
  assert.ok(html.includes('new THREE.Color(0x929b9d).offsetHSL(0,0,tone/260)'));
  assert.ok(html.includes('const jointMat=new THREE.MeshStandardMaterial({color:0x536267,roughness:1})'));
  assert.ok(html.includes('const edgeMat=new THREE.MeshStandardMaterial({color:0xc1cbca,roughness:.8})'));
});

test('3D structure badges show bounded store summaries and construction progress', () => {
  assert.ok(html.includes("const names={container:'CONT',storage:'STOR',terminal:'TERM',link:'LINK',lab:'LAB',factory:'FACT',spawn:'SPAWN',extension:'EXT',tower:'TOWER',powerSpawn:'PWR',nuker:'NUKE'}"));
  assert.ok(html.includes("formatStoreValue(p.storeUsed)+' / '+formatStoreValue(p.storeCapacity)"));
  assert.ok(html.includes("'BUILD '+name+' '+Math.round(100*p.progress/p.progressTotal)+'%'"));
  assert.ok(html.includes('ctx.measureText(text)'));
});

test('3D labels use fixed in-world sizing and tight text-fit badges', () => {
  assert.ok(html.includes('label.sprite.scale.set(c.width*.025,c.height*.025,1)'));
  assert.ok(html.includes('const fontSize=84,padX=48,padY=28'), 'badge text and padding should be doubled together');
  assert.ok(html.includes('c.width=Math.max(8,textWidth+padX*2)'));
  assert.ok(html.includes('c.height=Math.max(8,textHeight+padY*2)'));
  assert.ok(!html.includes('worldPerPixel'));
  assert.ok(!html.includes('camera.position.distanceTo(label.sprite.position)'));
});

test('the colony map is 3D-only and has no legacy SVG renderer or controls', () => {
  assert.ok(html.includes('<div class="iso-map" data-world-layout='));
  assert.ok(!html.includes('<svg class="iso-map'));
  assert.ok(!html.includes('function initializeColonyMapControls'));
  assert.ok(!html.includes('function animateColonyCreeps'));
  assert.ok(!html.includes('viewBox="0 0 500 330"'));
  assert.ok(html.includes("function setup(mapSource)"));
  assert.ok(html.includes("playback.playing&&now-playback.last>=500"));
});

test('North Star is a dedicated dashboard tab loaded from the canonical GitHub document', () => {
  assert.ok(html.includes('data-tab="north-star"'));
  assert.ok(html.includes('id="north-star"'));
  assert.ok(html.includes('<script src="north-star.js"></script>'));
  assert.ok(!html.includes('const northStar = ['));
  assert.ok(!html.includes('northStarOverview'));
});

test('legacy 2D and 2.5D map styling and controls are removed',()=>{
  assert.doesNotMatch(html,/\.colony-map-wrap|\.colony-map-head|\.map-palette-select|\.map-zoom-controls|\.map-creep-sprite|\.map-disclaimer/);
  assert.doesNotMatch(html,/\.iso-map\.palette-/);
  assert.ok(html.includes('class="room-3d-grid"'));
});
