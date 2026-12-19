'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {freshness}=require('../scripts/ai-workflow-audit');
test('unchanged source and test trees survive docs-only commits',()=>{assert.equal(freshness({head:'new',indexSha:'old',sourceTrees:'a\nb',indexTrees:'a\nb\n'}).indexCurrent,true);assert.equal(freshness({head:'new',indexSha:'old',sourceTrees:'a\nc',indexTrees:'a\nb'}).indexCurrent,false);});
