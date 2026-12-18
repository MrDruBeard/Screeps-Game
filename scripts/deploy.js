const fs = require('fs');
const path = require('path');
const { ScreepsAPI } = require('screeps-api');

const BRANCH = process.env.SCREEPS_BRANCH || 'default';
const SHARD = process.env.SCREEPS_SHARD || 'shard3';
const token = process.env.SCREEPS_TOKEN;
if (!token) {
  console.error('Missing SCREEPS_TOKEN');
  process.exit(1);
}

async function getCurrentTick() {
  const response = await fetch('https://screeps.com/api/game/time?shard=' + encodeURIComponent(SHARD) + '', {
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Could not read Screeps game tick: HTTP ' + response.status);
  const result = await response.json();
  if (!Number.isSafeInteger(result.time)) throw new Error('Screeps game-time response did not contain a valid tick');
  return result.time;
}

const srcDir = path.join(__dirname, '..', 'src');
const modules = {};
for (const file of fs.readdirSync(srcDir)) {
  if (file.endsWith('.js')) {
    modules[path.basename(file, '.js')] = fs.readFileSync(path.join(srcDir, file), 'utf8');
  }
}

(async () => {
  // Record the live tick immediately before uploading, so the follow-up backup
  // waits for 25 actual shard ticks rather than 25 seconds.
  const startTick = await getCurrentTick();
  const api = new ScreepsAPI({ token, protocol: 'https', hostname: 'screeps.com', port: 443, path: '/' });
  const res = await api.code.set(BRANCH, modules);
  const output = process.env.GITHUB_OUTPUT;
  if (output) fs.appendFileSync(output, 'start_tick=' + startTick + '\n');
  console.log('Deployment started at', SHARD, 'tick', startTick);
  console.log('Uploaded modules:', Object.keys(modules).join(', '));
  console.log('Response:', JSON.stringify(res));
})().catch(err => {
  console.error('Deploy failed:', err.message || err);
  process.exit(1);
});
