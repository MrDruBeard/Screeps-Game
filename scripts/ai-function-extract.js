'use strict';
const fs=require('node:fs'),path=require('node:path'),acorn=require('acorn');
function extract(source,name){
 const ast=acorn.parse(source,{ecmaVersion:'latest',sourceType:'script',locations:true});
 const matches=[];
 function walk(n){if(!n||typeof n!=='object')return;
 if(n.type==='FunctionDeclaration'&&n.id?.name===name)matches.push(n);
 if(n.type==='VariableDeclarator'&&n.id?.name===name&&['ArrowFunctionExpression','FunctionExpression'].includes(n.init?.type))matches.push(n);
 if(n.type==='Property'&&!n.computed&&(n.key?.name===name||n.key?.value===name)&&['FunctionExpression','ArrowFunctionExpression'].includes(n.value?.type))matches.push(n);
 for(const v of Object.values(n)){if(Array.isArray(v))v.forEach(walk);else if(v?.type)walk(v);}
 }
 walk(ast);
 return matches.map(n=>({start:n.loc.start.line,end:n.loc.end.line,source:source.slice(n.start,n.end)}));
}
function fromFile(file,name,root='.'){
 if(!/^src\/[\w.-]+\.js$/.test(file)||!/^[$\w]+$/.test(name))throw Error('Invalid source path or function name');
 return extract(fs.readFileSync(path.join(root,file),'utf8'),name);
}
if(require.main===module)console.log(JSON.stringify(fromFile(process.argv[2],process.argv[3])));
module.exports={extract,fromFile};
