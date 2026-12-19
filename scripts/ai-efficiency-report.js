'use strict';
const {audit,benchmark}=require('./ai-workflow-audit');
const fs=require('node:fs');
function report(){return {generatedAt:new Date().toISOString(),benchmark:benchmark(),documentation:audit(),functionRetrieval:require('./ai-task-benchmark').measure(),billing:null};}
function html(r){const escape=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>AI efficiency</title><style>body{font:16px system-ui;max-width:800px;margin:32px auto;padding:16px}pre{white-space:pre-wrap;background:#eee;padding:16px}</style><h1>AI efficiency report</h1><p>Local measured payloads and structural checks. Billing unavailable.</p><pre>'+escape(JSON.stringify(r,null,2))+'</pre></html>';}
if(require.main===module){const r=report();if(process.argv[2])fs.writeFileSync(process.argv[2],html(r));else console.log(JSON.stringify(r));}
module.exports={report,html};
