'use strict';
const fs=require('node:fs'),path=require('node:path'),{inspect}=require('./ai-code-index');
function extract(source,name){
 return inspect(source).functions.filter(f => f.name === name).map(({node}) => ({
   start: node.loc.start.line, end: node.loc.end.line, source: source.slice(node.start, node.end)
 }));
}
function fromFile(file,name,root='.'){
 if(!/^src\/[\w.-]+\.js$/.test(file)||!/^[$\w]+$/.test(name))throw Error('Invalid source path or function name');
 return extract(fs.readFileSync(path.join(root,file),'utf8'),name);
}
if(require.main===module)console.log(JSON.stringify(fromFile(process.argv[2],process.argv[3])));
module.exports={extract,fromFile};
