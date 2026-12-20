const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=file=>fs.readFileSync(__dirname+'/../'+file,'utf8');
test('public dashboard excludes retired notes, raw viewer and prototype data',()=>{
 const html=read('dashboard/public/index.html');
 assert.doesNotMatch(html,/ownerNote|archivedNote|gist\.github|\/gists|roadText|reviewRef|includePrototype|ringTiles/);
 assert.match(html,/fetch\('\.\/north-star\.md'/);
 assert.match(html,/id="searchRoad"/);
});
test('Pages publishes only runtime assets and retains local tools',()=>{
 const workflow=read('.github/workflows/dashboard-pages.yml');
 assert.doesNotMatch(workflow,/efficiency\.html|efficiency-benchmark\.json|north-star\.js|ai-efficiency-report/);
 assert.match(workflow,/path: \$\{\{ runner.temp \}\}\/site/);
 for(const file of ['north-star.md','perimeter.json','colony.json.gz'])assert.ok(workflow.includes(file));
 assert.ok(workflow.includes('cp feed.html "$RUNNER_TEMP/site/index.html"'));
 assert.doesNotMatch(workflow,/three\.module|analytics\.js|perimeter-view\.js|cp index\.html/);
 const feed=read('dashboard/public/feed.html');
 assert.match(feed,/href="\.\/colony\.json\.gz"/);
 assert.doesNotMatch(feed,/<script|localhost|rateLimits|account\/|usage\.json/i);
 for(const file of ['dashboard/public/north-star.js','scripts/ai-task-benchmark.js','scripts/ai-efficiency-report.js'])assert.ok(read(file).length);
 assert.doesNotMatch(read('scripts/backup-telemetry.js'),/ringTiles/);
});
