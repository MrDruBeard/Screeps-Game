'use strict';
const {review}=require('./perimeter-transition');
const symbols={constructedWall:'W',rampart:'G',road:':',spawn:'S',extension:'E',tower:'T',container:'C',controller:'U',terminalNode:'N'};
function neighbor(room,direction){
 const match=/^([WE])(\d+)([NS])(\d+)$/.exec(room||'');
 if(!match)return null;
 let x=match[1]==='W'?-Number(match[2])-1:Number(match[2]);
 let y=match[3]==='N'?-Number(match[4])-1:Number(match[4]);
 if(direction==='north')y--;if(direction==='south')y++;
 if(direction==='east')x++;if(direction==='west')x--;
 return (x<0?'W'+(-x-1):'E'+x)+(y<0?'N'+(-y-1):'S'+y);
}
function report(layout,room){
 const result=review(layout);
 const current=layout.terrainMap.split('').map(c=>({'0':'.','1':'#','2':'~'})[c]);
 const index=p=>p.y*50+p.x;
 for(const s of layout.structures) current[index(s)]=symbols[s.type]||'?';
 for(const s of layout.sources) current[index(s)]='M';
 for(const s of layout.minerals||[]) current[index(s)]='X';
 current[index(layout.controller)]='U';
 const lines=a=>Array.from({length:50},(_,y)=>a.slice(y*50,y*50+50).join('')).join('\n');
 if(result.status!=='advisory') return {status:'blocked',reason:result.reason,tick:layout.tick,current:lines(current)};
 const proposed=current.slice(),difference=current.slice();
 for(const p of result.removalCandidates){const i=index(p);proposed[i]=({'0':'.','1':'#','2':'~'})[layout.terrainMap[i]];difference[i]='-';}
 for(const p of result.retained) difference[index(p)]='=';
 const roads=new Set(result.proposal.accessRoads.map(index));
 for(const i of roads){proposed[i]='R';if(difference[i]!=='-')difference[i]='R';}
 const retained=new Set(result.retained.map(index));
 for(const p of result.proposal.stages.flat()){const i=index(p);proposed[i]=symbols[p.type];if(!retained.has(i))difference[i]=p.type==='rampart'?'G':'+';}
 return {status:'advisory',tick:layout.tick,current:lines(current),proposed:lines(proposed),difference:lines(difference),retained:result.retained.length,removals:result.removalCandidates.length,newWalls:result.proposal.stages[1].filter(p=>!retained.has(index(p))).length,gates:result.proposal.stages[0].length,exitDepth:result.proposal.depth,accessRoads:roads.size,accessRoutes:result.proposal.accessRoutes.map(r=>({...r,neighbor:neighbor(room,r.direction)})),activationHold:true};
}
module.exports={report};
