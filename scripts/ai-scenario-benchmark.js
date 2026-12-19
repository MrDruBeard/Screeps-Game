'use strict';
// Local requests only. Run separately from CI publication to avoid recursive tests.
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const {performance} = require('node:perf_hooks');
const {extract} = require('./ai-function-extract');
const {nextTask} = require('./ai-workflow-audit');

const scenarios = [
  ['economy', ['src/economy.js'], ([source]) => extract(source,'snapshot'), 'tests/economy.test.js'],
  ['telemetry', ['scripts/telemetry-digest.js'], ([source]) => extract(source,'digest'), 'tests/telemetry-digest.test.js'],
  ['resume', ['AGENTS.md','STATUS.md','docs/ai-task-queue.json'],
    ([instructions,status,queue]) => [instructions,status,nextTask(JSON.parse(queue))], 'tests/ai-workflow-audit.test.js']
];

function measure() {
  return scenarios.map(([task,files,select,suite]) => {
    const results = {task};
    let reference;
    for (const mode of ['whole','selective']) {
      const start = performance.now();
      let calls = 0, bytes = 0, testRuns = 0;
      function request(fn) {
        calls++;
        const payload = fn();
        bytes += Buffer.byteLength(payload);
        return payload;
      }
      const read = file => fs.readFileSync(file,'utf8');
      const answer = mode === 'whole' ? select(files.map(file => request(() => read(file)))) :
        JSON.parse(request(() => JSON.stringify(select(files.map(read)))));
      require('node:assert/strict').ok(task === 'resume' ? answer.length === 3 && (answer[2] === null || answer[2].approved) : answer.length === 1);
      if (reference) require('node:assert/strict').deepEqual(answer,reference);
      reference = answer;
      request(() => {
        testRuns++;
        execFileSync(process.execPath,['--test',suite],{stdio:'ignore'});
        return 'pass';
      });
      results[mode] = {bytes,calls,testRuns,elapsedMs:Math.round(performance.now()-start)};
    }
    return results;
  });
}
if (require.main === module) console.log(JSON.stringify(measure()));
