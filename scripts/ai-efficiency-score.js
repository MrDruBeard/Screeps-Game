'use strict';
const fs=require('node:fs');
function score(before,after){
 if(!before.task||before.task!==after.task)throw Error('Equivalent task identifiers required');
 const metrics={};
 for(const key of ['retrievedBytes','toolCalls','testRuns','elapsedMs']){
 const a=before[key],b=after[key];metrics[key]=Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>=0?{before:a,after:b,reductionPercent:a>0?100*(a-b)/a:null}:null;
 }
 return {task:before.task,metrics,note:'Observed workflow metrics only; not billed credit savings.'};
}

const routingMetrics = ['toolCalls', 'modelCalls', 'delegations', 'retries', 'testRuns', 'retrievedBytes', 'elapsedMs'];

function nonblank(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateRoutingRecord(record, route) {
  if (!record || record.route !== route || !nonblank(record.task) || !nonblank(record.revision)) {
    throw Error(`Expected a ${route} record with task and revision identifiers`);
  }
  const { acceptanceChecks, result } = record;
  if (!Array.isArray(acceptanceChecks) || acceptanceChecks.length === 0 ||
      !acceptanceChecks.every(nonblank) || new Set(acceptanceChecks).size !== acceptanceChecks.length) {
    throw Error(`Expected unique acceptance checks in the ${route} record`);
  }
  if (result?.status !== 'passed' || !nonblank(result.signature)) {
    throw Error(`Expected a successful result with a signature in the ${route} record`);
  }
  for (const key of routingMetrics) {
    const value = record[key];
    if (value == null) continue;
    const validNumber = key === 'elapsedMs' ? Number.isFinite(value) : Number.isSafeInteger(value);
    if (!validNumber || value < 0) throw Error(`Invalid ${key} in the ${route} record`);
  }
  if ((route === 'direct' && record.delegations > 0) || (route === 'delegated' && record.delegations === 0)) {
    throw Error(`Delegation count does not match the ${route} route`);
  }
}

function compareRouting(direct, delegated) {
  validateRoutingRecord(direct, 'direct');
  validateRoutingRecord(delegated, 'delegated');
  if (direct.task !== delegated.task || direct.revision !== delegated.revision) {
    throw Error('Equivalent task and revision identifiers required');
  }
  const acceptanceChecks = [...direct.acceptanceChecks].sort();
  const delegatedChecks = [...delegated.acceptanceChecks].sort();
  if (acceptanceChecks.length !== delegatedChecks.length || acceptanceChecks.some((check, index) => check !== delegatedChecks[index])) {
    throw Error('Equivalent acceptance checks required');
  }
  if (direct.result.signature !== delegated.result.signature) {
    throw Error('Equivalent successful result signatures required');
  }
  const metrics = {};
  for (const key of routingMetrics) {
    const directValue = direct[key] ?? null;
    const delegatedValue = delegated[key] ?? null;
    metrics[key] = {
      direct: directValue,
      delegated: delegatedValue,
      delta: directValue === null || delegatedValue === null ? null : delegatedValue - directValue,
    };
  }
  return {
    task: direct.task,
    revision: direct.revision,
    acceptanceChecks,
    result: { status: direct.result.status, signature: direct.result.signature },
    metrics,
    note: 'Observed workflow metrics only. Billing was not measured.',
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const readRecord = path => JSON.parse(fs.readFileSync(path, 'utf8'));
  if (args[0] === '--routing') {
    if (args.length !== 3) throw Error('Usage: ai-efficiency-score.js --routing direct.json delegated.json');
    console.log(JSON.stringify(compareRouting(...args.slice(1).map(readRecord))));
  } else {
    console.log(JSON.stringify(score(...args.slice(0, 2).map(readRecord))));
  }
}

module.exports = { score, compareRouting };
