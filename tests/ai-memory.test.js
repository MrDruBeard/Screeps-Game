'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
test('compact startup and required records', () => {
  const files = ['AGENTS.md','STATUS.md', ...['ROADMAP','NORTH_STAR','DECISIONS','CHANGELOG','PERFORMANCE','ARCHITECTURE','RUNBOOK'].map(n=>'docs/'+n+'.md'), 'docs/AI_EFFICIENCY.md'];
  for (const p of files) assert.ok(read(p).trim(),p);
  assert.ok(read('AGENTS.md').length + read('STATUS.md').length <= 6000,'startup character budget exceeded');
  assert.ok(read('STATUS.md').length <= 2000,'checkpoint too large');
  assert.match(read('STATUS.md'),/Next:/i);
  assert.match(read('STATUS.md'),/[0-9a-f]{7,40}/);
  assert.match(read('docs/ROADMAP.md'),/DEVELOPMENT_NORTH_STAR\.md/);
  assert.doesNotMatch(read('docs/ROADMAP.md'),/^\s*- \[[ x]\]/m);
  assert.match(read('docs/CHANGELOG.md'),/#147/);
});
test('canonical milestone headings are unique',()=>{
  const headings=read('docs/DEVELOPMENT_NORTH_STAR.md').match(/^## Milestone \d+/gm)||[];
  assert.equal(new Set(headings).size,headings.length);
});
