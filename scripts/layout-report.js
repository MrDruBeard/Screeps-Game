const fs=require('node:fs');
const path=require('node:path');
const {compareCapturedRoom}=require('../src/layoutOptimizer');
const {renderRoom,renderNetwork}=require('./layout-visual-export');
function report(layout,count){
 const comparison=compareCapturedRoom(layout,count,layout.reservations||[]);
 if(!comparison)throw Error('invalid layout or extension count');
 return [comparison.existing,...comparison.alternatives].map(candidate=>{
  const current=candidate.strategy==='existing';
  const geometry=current?layout:{...layout,structures:layout.structures.filter(p=>p.type!=='extension'),sites:[...(layout.sites||[]).filter(p=>p.type!=='extension'),...candidate.extensions.map(p=>({...p,type:'extension'}))]};
  return {strategy:candidate.strategy,requestedCount:count,extensionCount:candidate.extensions.length,score:candidate.score,geometry};
 });
}
function writeReport(layout,count,dir){
 const results=report(layout,count);
 fs.mkdirSync(dir,{recursive:true});
 for(const result of results){
  const prefix=path.join(dir,result.strategy);
  fs.writeFileSync(prefix+'.svg',renderRoom(result.geometry));
  fs.writeFileSync(prefix+'.mmd',renderNetwork(result.geometry));
 }
 fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify({scope:'extension-only; other footprints fixed',results},null,2));
 return results;
}
if(require.main===module){
 const layout=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 writeReport(layout,Number(process.argv[3]||60),process.argv[4]||'layout-report');
}
module.exports={report,writeReport};
