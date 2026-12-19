'use strict';
const fs=require('node:fs'),path=require('node:path');
function index(root='.'){
 const list=dir=>fs.readdirSync(path.join(root,dir)).filter(n=>n.endsWith('.js')).sort();
 const tests=list('tests');
 return list('src').map(name=>{const source=fs.readFileSync(path.join(root,'src',name),'utf8');const stem=name.replace(/\.js$/,'');return {file:'src/'+name,lines:source.split('\n').length,functions:[...source.matchAll(/^\s*(?:async\s+)?function\s+(\w+)\s*\(/gm)].map(m=>m[1]),requires:[...new Set([...source.matchAll(/\brequire\(['"]([^'"]+)['"]\)/g)].map(m=>m[1]))],candidateTests:tests.filter(t=>t.toLowerCase().includes(stem.toLowerCase())).map(t=>'tests/'+t)};});
}
if(require.main===module){const q=process.argv[2]?.toLowerCase();console.log(JSON.stringify(index().filter(x=>!q||JSON.stringify(x).toLowerCase().includes(q))));}
module.exports={index};
