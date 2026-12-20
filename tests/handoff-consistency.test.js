const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('handoff has explicit mode and next assignment', () => {
  const status = read('STATUS.md');
  assert.match(status, /^Mode:\s*\S/m);
  assert.match(status, /^Next:\s*\S/m);
  assert.match(read('AGENTS.md'), /current mode/i);
});

test('canonical roadmap and archived evidence remain discoverable', () => {
  const plan = read('docs/IMPLEMENTATION_PLAN.md');
  for (let phase = 1; phase <= 10; phase++) {
    assert.match(plan, new RegExp('^\\| ' + phase + ' \\|', 'm'));
  }
  assert.match(plan, /Phase completion gates/);
  assert.match(read('docs/WORKFORCE_ARCHITECTURE.md'), /IMPLEMENTATION_PLAN\.md/);
  assert.match(read('docs/DEVELOPMENT_NORTH_STAR.md'), /archive\/2026-12-20-north-star\.md/);
  assert.ok(read('docs/archive/2026-12-20-north-star.md').length > 0);
});
