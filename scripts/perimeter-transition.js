'use strict';
const {plan}=require('./perimeter');
const key=p=>p.x+':'+p.y;
function review(layout, options={}) {
 const existing=layout.structures.filter(s=>s.type==='constructedWall');
 const proposed=plan({...layout,structures:layout.structures.filter(s=>s.type!=='constructedWall')},options);
 if(proposed.status!=='proposal') return {status:'blocked',reason:proposed.reason,removalCandidates:[]};
 const walls=new Set(proposed.stages[1].map(key));
 const gates=new Set(proposed.stages[0].map(key));
 const roads=new Set(proposed.accessRoads.map(key));
 const retained=existing.filter(s=>walls.has(key(s))).map(s=>({x:s.x,y:s.y}));
 const removalCandidates=existing.filter(s=>!walls.has(key(s))).map(s=>({x:s.x,y:s.y,gateConflict:gates.has(key(s)),roadConflict:roads.has(key(s))}));
 return {status:'advisory',proposal:{...proposed,batch:removalCandidates.length?[]:proposed.batch},retained,removalCandidates,requiresLiveReview:true,activationHold:true};
}
module.exports={review};
