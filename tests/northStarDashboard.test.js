'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const northStar=require('../dashboard/public/north-star.js');

test('North Star parser groups checklist entries under their Markdown headings',()=>{
 const parsed=northStar.parseMarkdown('# Project\n\n## Milestone 1\n### Traffic\n- [ ] Planned item\n- [x] Finished item\n- [~] Active item\n');
 assert.equal(parsed.length,1);
 assert.equal(parsed[0].title,'Milestone 1');
 assert.equal(parsed[0].groups[0].title,'Traffic');
 assert.deepEqual(parsed[0].groups[0].items.map(x=>x.state),['done','active','planned']);
});

test('North Star parser automatically sorts completed, active and planned items',()=>{
 const parsed=northStar.parseMarkdown('## Miscellaneous / Dashboard\n- [ ] Later\n- [x] First\n- [>] Working\n- [x] Also done\n');
 assert.deepEqual(parsed[0].groups[0].items.map(x=>x.title),['First','Also done','Working','Later']);
});

test('North Star parser ignores unchecked prose and preserves separate sections',()=>{
 const parsed=northStar.parseMarkdown('## Milestone\nSome explanatory text.\n- [x] Done\n## Miscellaneous / Dashboard\n- [ ] Dashboard task\n');
 assert.equal(parsed.length,2);
 assert.equal(parsed[0].groups[0].items.length,1);
 assert.equal(parsed[1].title,'Miscellaneous / Dashboard');
});
