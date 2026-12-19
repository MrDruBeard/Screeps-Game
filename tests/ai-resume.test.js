'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {preflight} = require('../scripts/ai-preflight');
const {checkpoint, resume} = require('../scripts/ai-checkpoint');
const {freshness} = require('../scripts/ai-workflow-audit');
const fs = require('node:fs');

test('fresh chat recovers scope and next action offline without a transcript', () => {
  const inputs = [];
  const p = preflight((cmd, args) => {
    assert.equal(cmd, 'git');
    assert.notEqual(args[0], 'ls-remote');
    return null;
  }, file => { inputs.push(file); return fs.readFileSync(file, 'utf8'); }, true);
  const r = resume(p, require('../docs/ai-task-queue.json'));
  assert.deepEqual(inputs, ['STATUS.md']);
  assert.ok(r.next && r.baseline);
  assert.equal(r.openPRs, null);
  assert.equal(r.changedSinceBaseline, null);
  assert.equal(r.indexForLocalHead.source, false);
  assert.equal(r.telemetry.fresh, false);
  assert.match(r.policy, /No new authorization/);
  assert.ok(r.verify.some(v => v.includes('main')));
  assert.match(fs.readFileSync('docs/START_CHAT.md','utf8'), /AGENTS\.md.*STATUS\.md/);
});

test('pinned archive distinguishes test-only changes from stale source and unverified main', () => {
  const head = 'a'.repeat(40), archive = 'b'.repeat(40);
  const p = preflight((cmd,args) => {
    if (cmd === 'gh') return '[]';
    switch (args[0]) {
      case 'rev-parse': return args.length === 2 ? head : 'abc\ndef\n123';
      case 'ls-remote': return head+'\trefs/heads/main\n'+archive+'\trefs/heads/telemetry-data';
      case 'show':
        assert.ok(args[1].startsWith(archive+':'));
        return args[1].endsWith('.trees') ? 'abc\n999\n123' :
          JSON.stringify({capturedAt:new Date(1000),heartbeat:{tick:21}});
      default: return '';
    }
  }, () => 'Next: inspect queue\nGameplay development and uploads paused. Baseline '+head);
  const r = resume(p, [{category:'gameplay',state:'ready',approved:true,id:'game'}], 2000);
  assert.deepEqual(r.indexForLocalHead, {changed:['tests'],source:true,tests:false});
  assert.equal(r.gameplayPaused,true);
  const newer = resume({...p,changes:'STATUS.md\nscripts/ai-checkpoint.js'},[]);
  assert.equal(newer.changedSinceBaseline.count,2);
  assert.equal(r.efficiencyCandidate,null);
  assert.equal(r.telemetry.fresh,true);
  assert.equal(r.telemetry.tick,21);
  assert.ok(r.verify.some(v => v.includes('test candidates')));
  assert.equal(resume({...p,indexDirty:' M src/main.js'},[]).indexForLocalHead.source,false);
  for (const indexTrees of ['aaa def 123','abc def 999','abc def','']) {
    assert.equal(freshness({...p,indexTrees,indexSha:head}).sourceCurrent,false);
  }
});

test('orchestrator draft keeps progress and unresolved questions without copying the digest', () => {
  const details = {objective:'inspect', progress:'reviewed', files:['scripts/ai-context.js'],
    approvals:'read only', questions:['scope?'], validation:'pending', deployment:'none'};
  const draft = checkpoint({digest:{heartbeat:{tick:8},rooms:[{}]}},'check tests','scope',details);
  for (const [key,value] of Object.entries(details)) assert.deepEqual(draft[key],value);
  assert.equal(draft.telemetryTick,8);
  assert.equal(draft.digest,undefined);
  assert.equal(draft.blockers,'scope');
});
