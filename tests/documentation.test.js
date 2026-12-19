'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseMarkdown } = require('../dashboard/public/north-star.js');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const roadmap = 'docs/DEVELOPMENT_NORTH_STAR.md';

test('project guides point to existing repository files', () => {
  const guides = ['AGENTS.md', 'README.md', 'dashboard/README.md',
    ...fs.readdirSync(path.join(root, 'docs')).filter(f => f.endsWith('.md')).map(f => 'docs/' + f)];
  for (const file of guides) {
    for (const [, link] of read(file).matchAll(/\]\(([^)]+)\)/g)) {
      if (/^(?:[a-z]+:|#)/i.test(link)) continue;
      const target = path.resolve(root, path.dirname(file), decodeURIComponent(link.split('#')[0]));
      assert.ok(fs.existsSync(target), file + ' has a broken link to ' + link);
    }
  }
});

test('Pages publishes the canonical checklist and documentation edits skip the bot', () => {
  const pages = read('.github/workflows/dashboard-pages.yml');
  const deploy = read('.github/workflows/deploy.yml');
  const trigger = deploy.split('workflow_dispatch:')[0];
  assert.match(trigger, /branches: \[main, master\]/);
  assert.equal(trigger.slice(trigger.indexOf('    paths:')).trim(), "paths:\n      - 'src/*.js'");
  assert.ok(deploy.includes('  workflow_dispatch:'));
  assert.ok(pages.split('workflow_dispatch:')[0].includes("'" + roadmap + "'"));
  assert.ok(pages.includes('cp ' + roadmap + ' dashboard/public/north-star.md'));
  const sections = parseMarkdown(read(roadmap));
  for (const title of ['Milestone 1', 'Milestone 2', 'Miscellaneous / Dashboard']) {
    assert.ok(sections.some(s => s.title.startsWith(title) && s.groups.some(g => g.items.length)), title);
  }
});
