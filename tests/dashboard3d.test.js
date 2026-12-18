'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../dashboard/public/index.html'), 'utf8');

test('dashboard inline scripts remain syntactically valid', () => {
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1].trim())
    .filter(source => source.includes('THREE.WebGLRenderer'));
  assert.equal(scripts.length, 1, 'expected the native 3D renderer script');
  assert.doesNotThrow(() => new vm.Script(scripts[0]), '3D renderer inline script should parse');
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
});
