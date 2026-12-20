'use strict';
window.loadPerimeter=async function(){
 const status=document.getElementById('perimeterStatus'),root=document.getElementById('perimeterViews');
 try{
 const response=await fetch('./perimeter.json',{cache:'no-store'});
 if(!response.ok)throw Error('Report unavailable');
 const r=await response.json();
 status.textContent='Advisory only · '+(r.room||'W19N23')+' · '+(r.capturedAt||'Unknown capture')+' · layout tick '+(r.tick??'unknown')+(r.status==='blocked'?' · '+r.reason:'');
 root.replaceChildren();
 const cards=document.createElement('div');cards.className='cards';root.append(cards);
 const colors={'#':'#303640','.':'#a5a18b','~':'#536b48','W':'#bd7750',':':'#d7d4c5','S':'#4b9aff','E':'#70a9db','T':'#ac80df','C':'#e0bd62','M':'#f7d447','U':'#48c9b0','G':'#54d9ff','+':'#77df94','-':'#f36b6b','=':'#e5c35a','R':'#ad91ff'};
 for(const [key,title] of [['current','Current'],['proposed','Proposed'],['difference','Comparison']]){
 if(typeof r[key]!=='string')continue;
 const lines=r[key].split('\n');if(lines.length!==50||lines.some(l=>l.length!==50))throw Error('Invalid map dimensions');
 const panel=document.createElement('div');panel.className='panel';cards.append(panel);
 const h=document.createElement('h3');h.textContent=title;panel.append(h);
 const canvas=document.createElement('canvas');canvas.width=500;canvas.height=500;canvas.setAttribute('aria-label',title+' colony map');panel.append(canvas);
 const ctx=canvas.getContext('2d');lines.forEach((line,y)=>Array.from(line).forEach((c,x)=>{ctx.fillStyle=colors[c]||'#777';ctx.fillRect(x*10,y*10,10,10)}));
 if(key!=='current')for(const route of r.accessRoutes||[]){
   const {x,y}=route.gate;
   const k=route.path.findIndex(p=>p.x===x&&p.y===y);
   if(k<1||k+1>=route.path.length)continue;
   const a=route.path[k-1],b=route.path[k+1];
   ctx.strokeStyle=colors.R;ctx.lineWidth=4;ctx.beginPath();
   ctx.moveTo(a.x*10+5,a.y*10+5);ctx.lineTo(b.x*10+5,b.y*10+5);ctx.stroke();
 }
 const d=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');summary.textContent='ASCII layout';pre.textContent=r[key];d.append(summary,pre);panel.append(d);
 }
 const legend=document.createElement('p');legend.textContent='Orange: existing wall · Green: new wall · Red: removal · Gold: retained · Purple: planned access road · Cyan with purple stripe: paved gate · Dark gray: terrain wall';root.append(legend);
 if(r.status==='advisory'){const p=document.createElement('p');p.textContent=(r.exitDepth?'Exit perimeter · '+r.exitDepth+' tiles from edge or exits. ':'')+'Construction preview: '+r.retained+' retained, '+r.removals+' removal candidates, '+r.newWalls+' new walls, '+r.gates+' gates, '+(r.accessRoads??0)+' planned road tiles. Access roads → private gates → walls. Construction and legacy-wall removal remain on hold.';root.append(p);const routes=document.createElement('p');routes.textContent='Useful exit directions: '+(r.accessRoutes||[]).map(a=>a.direction+' gate ('+a.gate.x+', '+a.gate.y+')'+(a.neighbor?' → '+a.neighbor:'')+' ('+a.path.length+' tiles)').join(' · ')+' · Neighboring rooms: planning only.';root.append(routes)}
 }catch(e){root.replaceChildren();status.textContent='Perimeter report unavailable: '+e.message}
};
