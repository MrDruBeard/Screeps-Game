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
 for(const file of ['north-star.md','perimeter.json','THREE-LICENSE.txt','colony.json.gz'])assert.ok(workflow.includes(file));
 for(const file of ['dashboard/public/north-star.js','scripts/ai-task-benchmark.js','scripts/ai-efficiency-report.js'])assert.ok(read(file).length);
 assert.doesNotMatch(read('scripts/backup-telemetry.js'),/ringTiles/);
});
