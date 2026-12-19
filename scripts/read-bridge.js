'use strict';
// Only aggregate digest fields cross this boundary. No API tokens or Memory.
const {execFileSync} = require('node:child_process');
const {bridge,collector,mcpTool} = require('./bridge-core');
function archive(sha) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('full archive SHA required');
  return () => execFileSync('git',['show',sha+':latest-digest.json'],
    {encoding:'utf8',maxBuffer:65536,timeout:5000,stdio:['ignore','pipe','pipe']});
}
module.exports = {archive,bridge,collector,mcpTool};
if (require.main === module) {
  const [sha,kind,room,...extra] = process.argv.slice(2);
  Promise.resolve().then(()=>{
    if (extra.length) throw Error('unexpected arguments');
    return bridge({backup:archive(sha)})({kind,room});
  }).then(x=>console.log(JSON.stringify(x))).catch(()=>{console.error('Query unavailable');process.exitCode=1;});
}
