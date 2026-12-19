'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {extract,fromFile}=require('../scripts/ai-function-extract');
const {measure}=require('../scripts/ai-task-benchmark');
test('extracts complete declarations despite braces in strings and nested functions',()=>{const s='function a(){const x="}";function b(){return 1;}return b();}\nfunction c(){}';assert.equal(extract(s,'a')[0].source,s.split('\n')[0]);});
test('extracts arrows and preserves ambiguous matches',()=>{assert.equal(extract('const a=()=>1;','a')[0].source,'a=()=>1');assert.equal(extract('function a(){} function b(){function a(){}}','a').length,2);});
test('rejects traversal and measures equivalent retrieval',()=>{assert.throws(()=>fromFile('../x.js','a'));assert.ok(measure().cases.length>0);});

test('extracts named object methods and function properties',()=>{assert.equal(extract('const o={a(){return 1;}}','a')[0].source,'a(){return 1;}');assert.equal(extract('const o={a:()=>1}','a')[0].source,'a:()=>1');});
