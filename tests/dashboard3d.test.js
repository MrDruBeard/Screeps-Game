'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../dashboard/public/index.html'), 'utf8');

test('dashboard inline scripts remain syntactically valid', () => {
  const scripts = [...html.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script>/gi)]
    .map(match => match[1].trim())
    .filter(Boolean);
  assert.ok(scripts.length > 0, 'expected inline dashboard scripts');
  scripts.forEach((source, index) => {
    assert.doesNotThrow(() => new vm.Script(source), 'inline script ' + index + ' should parse');
  });
});

test('3D overlay controls are exclusive but allow both layers off', () => {
  assert.match(html, /activeOverlay=heatMesh\?'heat':null/);
  assert.match(html, /activeOverlay=activeOverlay==='heat'\?null:'heat'/);
  assert.match(html, /activeOverlay=activeOverlay==='decisions'\?null:'decisions'/);
  assert.match(html, /heatMesh\.visible=activeOverlay==='heat'/);
  assert.match(html, /decisionMesh\.visible=activeOverlay==='decisions'/);
  assert.match(html, /world3d-legend/);
});

test('3D creep labels include energy, capacity, role and current action', () => {
  assert.match(html, /cargoEnergy:p\[13\],cargoCapacity:p\[14\],working:p\[15\]/);
  assert.match(html, /energy\+'\/'\+capacity/);
  assert.match(html, /role\+'  '\+decision/);
});

test('road construction sites retain their structure type and use a distinct 3D model', () => {
  assert.match(html, /siteType:p\.type/);
  assert.match(html, /p\.type==='site'&&p\.siteType==='road'/);
  assert.match(html, /p\.type==='road'/);
});
