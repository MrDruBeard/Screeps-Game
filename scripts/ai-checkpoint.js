'use strict';
const fs = require('node:fs');
const {preflight} = require('./ai-preflight');
const {freshness, nextTask} = require('./ai-workflow-audit');

function checkpoint(p, next, blockers, details = {}) {
  if (!next?.trim() || !blockers?.trim()) throw Error('Explicit next action and blockers required');
  const {objective, progress, files, approvals, questions, validation, deployment} = details;
  return {head:p.head, branch:p.branch, remoteMain:p.remoteMain, dirty:p.dirty,
    openPRs:p.openPRs, telemetryTick:p.digest?.heartbeat?.tick ?? null,
    capturedAt:new Date().toISOString(), telemetryCapturedAt:p.digest?.capturedAt ?? null,
    mainRuns:p.runs ?? null, policy:'AGENTS.md, STATUS.md, docs/DECISIONS.md',
    routing:'docs/AI_EFFICIENCY.md#selective-delegation',
    objective:objective ?? null, progress:progress ?? null, files:files ?? null,
    approvals:approvals ?? null, questions:questions ?? null,
    validation:validation ?? null, deployment:deployment ?? null, next, blockers,
    note:'Draft only. Verify approvals, validation and deployment separately. Never overwrite STATUS automatically.'};
}

// Pages runs triggered by backups can supersede the push deployment.
function pagesEvidence(runs, sha) {
  const pages = (runs || []).filter(r => sha && r.headSha === sha &&
    r.workflowName === 'Deploy telemetry dashboard to GitHub Pages' &&
    ['push','workflow_run'].includes(r.event))
    .sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.databaseId - a.databaseId);
  const latest = pages[0];
  const superseded = latest?.conclusion === 'success'
    ? pages.slice(1).filter(r => r.conclusion === 'cancelled').map(r => r.databaseId) : [];
  return {latest:latest?.databaseId ?? null, conclusion:latest?.conclusion ?? null, superseded};
}

function resume(p, tasks, now = Date.now()) {
  const pages = pagesEvidence(p.runs, p.remoteMain);
  const evidence = freshness({...p, capturedAt:p.digest?.capturedAt, now});
  const clean = p.indexDirty === '';
  const baseline = p.baseline;
  const changedFiles = p.changes == null ? null : p.changes.split('\n').filter(Boolean);
  const next = p.status.match(/^Next:\s*(.+)$/mi)?.[1] ?? null;
  const task = nextTask(tasks, true);
  const current = !!p.head && p.head === p.remoteMain;
  const verify = [];
  if (!current) verify.push('Verify main before edits. Preserve local work.');
  if (p.dirty !== '') verify.push('Check working tree and unfinished changes.');
  if (!baseline || baseline !== p.head) verify.push('Compare STATUS evidence with HEAD before reusing it.');
  if (!Array.isArray(p.openPRs)) verify.push('Check open PRs.');
  if (!p.runs?.some(r => r.workflowName === 'Validate Screeps code' && r.conclusion === 'success') ||
      p.runs.some(r => r.conclusion !== 'success' && !pages.superseded.includes(r.databaseId))) verify.push('Check main validation and deployments.');
  if (!clean || !evidence.sourceCurrent) verify.push('Use local source or rebuild the index.');
  else if (!evidence.testCandidatesCurrent) verify.push('Refresh test candidates locally.');
  if (!evidence.telemetryCurrent) verify.push('Refresh telemetry before live claims.');
  return {
    head:p.head, branch:p.branch, remoteMain:p.remoteMain, baseline,
    changedSinceBaseline:changedFiles && {count:changedFiles.length, files:changedFiles.slice(0,12)},
    openPRs:p.openPRs, mainRuns:p.runs, pages, archive:p.archive,
    indexForLocalHead:{changed:evidence.changed, source:clean && evidence.sourceCurrent,
      tests:clean && evidence.testCandidatesCurrent},
    telemetry:{capturedAt:p.digest?.capturedAt ?? null, tick:p.digest?.heartbeat?.tick ?? null,
      fresh:evidence.telemetryCurrent},
    next, efficiencyCandidate:task?.id ?? null,
    gameplayPaused:/gameplay(?: development and uploads)? paused/i.test(p.status) ? true : null,
    verify, policy:'Read AGENTS.md and STATUS.md. Confirm scope in docs/DECISIONS.md. No new authorization.',
    routing:'docs/AI_EFFICIENCY.md#selective-delegation'
  };
}

if (require.main === module) {
  const [first, second, file] = process.argv.slice(2);
  if (first === '--resume') {
    const p = preflight(undefined, undefined, second === '--offline');
    console.log(JSON.stringify(resume(p, JSON.parse(fs.readFileSync('docs/ai-task-queue.json','utf8')))));
  } else {
    const details = file ? JSON.parse(fs.readFileSync(file,'utf8')) : {};
    console.log(JSON.stringify(checkpoint(preflight(), first, second, details)));
  }
}
module.exports = {checkpoint, resume, pagesEvidence};
