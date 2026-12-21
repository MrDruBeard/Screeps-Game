const fs=require('node:fs');
const palette={road:'#8b929a',spawn:'#547fa9',extension:'#c49b51',storage:'#a77944',link:'#459b83',terminal:'#756ca0',factory:'#9b759c',lab:'#58a8a8',container:'#aa916c',controller:'#ddd',source:'#e4cb63',constructedWall:'#555',rampart:'#54735c'};
const valid=p=>Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.x<50&&p.y>=0&&p.y<50;
function renderRoom(layout){
 if(!/^[0-3]{2500}$/.test(layout.terrainMap))throw Error('invalid terrain');
 const cells=[];
 for(let i=0;i<2500;i++){const t=Number(layout.terrainMap[i]);cells.push('<rect x="'+i%50+'" y="'+Math.floor(i/50)+'" width="1" height="1" fill="'+(t&1?'#343941':t&2?'#53634a':'#20262d')+'"/>');}
 const objects=[...(layout.structures||[]),...(layout.sites||[]).map(p=>({...p,planned:true})),...(layout.sources||[]).map(p=>({...p,type:'source'})),...(layout.controller?[{...layout.controller,type:'controller'}]:[])];
 for(const p of objects.filter(valid).sort((a,b)=>(a.type==='road'?0:1)-(b.type==='road'?0:1))){
 const color=Object.hasOwn(palette,p.type)?palette[p.type]:'#999';
 cells.push('<rect x="'+(p.x+.1)+'" y="'+(p.y+.1)+'" width=".8" height=".8" rx=".12" fill="'+color+'" opacity="'+(p.planned?.45:1)+'"/>');
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50" width="750" height="750">'+cells.join('')+'</svg>';
}
function renderNetwork(layout){
 const groups={source:(layout.sources||[]).length,storage:0,spawn:0,extension:0,link:0,terminal:0,factory:0,lab:0,controller:layout.controller?1:0};
 for(const p of [...(layout.structures||[]),...(layout.sites||[])])if(Object.hasOwn(groups,p.type))groups[p.type]++;
 const lines=['flowchart LR'];
 for(const [type,n] of Object.entries(groups))if(n)lines.push('  '+type+'["'+type+' ('+n+')"]');
 for(const [a,b] of [['source','storage'],['source','link'],['link','storage'],['storage','spawn'],['spawn','extension'],['storage','controller'],['storage','terminal'],['storage','factory'],['storage','lab']])if(groups[a]&&groups[b])lines.push('  '+a+' -.-> '+b);
 return lines.join('\n')+'\n';
}
if(require.main===module){
 const layout=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),prefix=process.argv[3]||'layout';
 fs.writeFileSync(prefix+'.svg',renderRoom(layout));fs.writeFileSync(prefix+'.mmd',renderNetwork(layout));
}
module.exports={renderRoom,renderNetwork};
