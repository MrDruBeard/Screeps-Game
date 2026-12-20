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


const srcDir = path.join(__dirname, '..', 'src');
const modules = {};
for (const file of fs.readdirSync(srcDir)) {
  if (file.endsWith('.js')) {
    modules[path.basename(file, '.js')] = fs.readFileSync(path.join(srcDir, file), 'utf8');
  }
}

(async () => {
  const api = new ScreepsAPI({ token, protocol: 'https', hostname: 'screeps.com', port: 443, path: '/' });
  await api.code.set(BRANCH, modules);
  const response = await fetch('https://screeps.com/api/user/code?branch=%24activeWorld', {
    method: 'GET', redirect: 'error', headers: { 'X-Token': token, Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Uploaded revision verification HTTP ' + response.status);
  const data = await response.json();
  if (data?.ok !== 1 || data.branch !== BRANCH || !data.modules ||
      Object.keys(data.modules).length !== Object.keys(modules).length ||
      !Object.keys(modules).every(name => data.modules[name] === modules[name])) {
    throw new Error('Active branch or uploaded modules could not be verified');
  }
  console.log('Verified active World branch and uploaded modules for', SHARD);
})().catch(err => {
  console.error('Deploy failed; upload or verification unsuccessful.');
  process.exit(1);
});
