'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('legacy wall cleanup is retired and cannot run from the live loop',()=>{
 const source=fs.readFileSync('src/main.js','utf8');
 assert.doesNotMatch(source,/clearReviewedRoads|legacyWalls|legacyCursor84978043/);
});
