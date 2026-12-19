'use strict';
const fs = require('node:fs');
const {spawnSync} = require('node:child_process');
const repo = 'MrDruBeard/Screeps-Game';

function command(cmd, args) {
  const r = spawnSync(cmd, args, {encoding:'utf8', timeout:15000, maxBuffer:1024*1024});
  return r.status === 0 ? r.stdout.trim() : null;
}

function preflight(run = command, read = p => fs.readFileSync(p,'utf8'), offline = false) {
  const git = (...args) => run('git', args);
  const gh = (...args) => offline ? null : run('gh', args);
  const parse = s => { try { return JSON.parse(s); } catch { return null; } };
  const head = git('rev-parse','HEAD');
  const status = read('STATUS.md');
  const baseline = status.match(/\b[0-9a-f]{40}\b/i)?.[0] ?? null;
  const changes = baseline && head && baseline !== head ?
    git('diff','--name-only',baseline,head,'--') : null;
  const refs = offline ? null : git('ls-remote','origin','refs/heads/main','refs/heads/telemetry-data');
  const ref = name => refs?.split('\n').find(s => s.endsWith('refs/heads/'+name))?.split(/\s+/)[0] || null;
  const remoteMain = ref('main'), archive = ref('telemetry-data');
  const archiveFile = file => {
    if (!archive) return null;
    return git('show',archive+':'+file) ?? gh('api','repos/'+repo+'/contents/'+file+'?ref='+archive,
      '-H','Accept: application/vnd.github.raw+json');
  };
  const sourceTrees = git('rev-parse','HEAD:src','HEAD:tests','HEAD:scripts/ai-code-index.js');
  const indexTrees = archiveFile('code-index.trees');
  const indexSha = indexTrees == null ? archiveFile('code-index.sha') : null;
  const digest = parse(archiveFile('latest-digest.json'));
  const openPRs = parse(gh('pr','list','--repo',repo,'--limit','20','--json','number,headRefName,isDraft'));
  const runs = remoteMain ? parse(gh('run','list','--repo',repo,'--commit',remoteMain,
    '--limit','10','--json','databaseId,workflowName,status,conclusion,event,headSha,createdAt')) : null;
  return {head, branch:git('branch','--show-current'), dirty:git('status','--porcelain'),
    remoteMain, openPRs, status, baseline, changes, digest, archive, sourceTrees, indexTrees, indexSha, runs,
    indexDirty:git('status','--porcelain','--','src','tests','scripts/ai-code-index.js')};
}
if (require.main === module) console.log(JSON.stringify(preflight()));
module.exports = {preflight};
