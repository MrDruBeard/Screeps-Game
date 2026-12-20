'use strict';
window.loadPerimeter=async function(){
 const status=document.getElementById('perimeterStatus'),root=document.getElementById('perimeterViews');
 try{
 const response=await fetch('./perimeter.json',{cache:'no-store'});
 if(!response.ok)throw Error('Report unavailable');
 const r=await response.json();
 status.textContent='Defense · '+(r.room||'W19N23')+' · '+(r.capturedAt||'Unknown capture')+' · layout tick '+(r.tick??'unknown')+(r.status==='blocked'?' · '+r.reason:'');
 root.replaceChildren();
 const cards=document.createElement('div');cards.className='cards';root.append(cards);
 const colors={'#':'#303640','.':'#a5a18b','~':'#536b48','W':'#bd7750',':':'#d7d4c5','S':'#4b9aff','E':'#70a9db','T':'#ac80df','C':'#e0bd62','M':'#f7d447','U':'#48c9b0','G':'#54d9ff','+':'#77df94','-':'#f36b6b','=':'#478782','!':'#e5c35a','R':'#ad91ff'};
 for(const [key,title] of [['current','Current'],['proposed','Approved'],['difference','Work remaining']]){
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
 const legend=document.createElement('p');legend.textContent='Orange walls · Cyan shields and gates · Purple access roads · Dark green built · Light green pending · Yellow construction · Red below 10k HP or half road health';root.append(legend);
 if(r.progress){
   const p=document.createElement('p'),a=r.progress;
   p.textContent='Outer walking routes '+a.outerAccess+' · Confirmed private '+a.privateShields+'/2 shields and '+a.privateGates+'/2 gates · Core shields '+a.core+'/2 · Access roads '+a.roads+'/20 · Gates '+a.gates+'/2 · Walls '+a.walls+'/38 · Outer coverage '+(a.walls+a.gates)+'/40 · '+a.sites+' sites · Weakest built defense '+(a.minimum??'—')+' HP · '+a.ready+'/42 at 10k HP · ≈ '+a.cost.toLocaleString()+' energy remaining to 10k (excluding decay and travel).';
   root.insertBefore(p,cards);
 }
 }catch(e){root.replaceChildren();status.textContent='Perimeter report unavailable: '+e.message}
};
