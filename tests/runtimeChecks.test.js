const test = require('node:test');
const assert = require('node:assert/strict');
const { checkActiveBranch, runtimeWarnings } = require('../scripts/backup-telemetry');

test('branch comparison uses only GET and returns a fixed status without code or names', async () => {
  for (const [branch, expected] of [['default', 'match'], ['private', 'mismatch'],
    [null, 'unknown'], ['', 'unknown'], ['$activeWorld', 'unknown']]) {
    let calls = 0;
    const check = await checkActiveBranch('fixture', 'default', async (url, options) => {
      calls++;
      assert.equal(new URL(url).searchParams.get('branch'), '$activeWorld');
      assert.equal(options.method, 'GET');
      assert.equal(options.redirect, 'error');
      return { ok: true, json: async () => ({ ok: 1, branch, modules: { main: 'private' } }) };
    });
    assert.equal(calls, 1);
    assert.equal(check, expected);
  }
});

test('unavailable branch cannot block an encrypted backup', async () => {
  for (const request of [async () => { throw Error('timeout'); }, async () => ({ ok: false }),
    async () => ({ ok: true, json: async () => ({ error: 'denied' }) })]) {
    assert.equal(await checkActiveBranch('fixture', 'default', request), 'unknown');
  }
});

test('flag observed lag, unknown clocks, branch mismatch and loop errors independently', () => {
  const summary = { freshness: { rooms: [{ frameLagTicks: 0 }] }, activeBranchCheck: 'match' };
  assert.deepEqual(runtimeWarnings(summary), []);
  summary.freshness.rooms[0].frameLagTicks = null;
  assert.deepEqual(runtimeWarnings(summary), ['freshness-unknown']);
  summary.freshness.rooms[0].frameLagTicks = 383;
  summary.activeBranchCheck = 'mismatch';
  summary.runtimeHeartbeat = { consecutiveFailures: 1 };
  assert.deepEqual(runtimeWarnings(summary), ['active-branch-mismatch', 'loop-failures', 'frame-lag']);
});

test('check the complete deployed code even when the branch name matches', () => {
  const { compareModules } = require('../scripts/backup-telemetry');
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = path.resolve(__dirname, '../src');
  const modules = Object.fromEntries(fs.readdirSync(dir).filter(f => f.endsWith('.js'))
    .map(f => [f.slice(0, -3), fs.readFileSync(path.join(dir, f), 'utf8')]));
  assert.equal(compareModules(modules), 'match');
  assert.equal(compareModules({ ...modules, main: '' }), 'mismatch');
  assert.equal(compareModules({ ...modules, 'README.md': 'unexpected' }), 'mismatch');
  assert.equal(compareModules(undefined), 'unknown');
});
