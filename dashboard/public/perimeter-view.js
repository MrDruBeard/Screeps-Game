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
 if(Array.isArray(r.infrastructure)&&r.infrastructure.length) {
   const section=document.createElement('section');
   section.className='panel';
   root.prepend(section);
   const heading=document.createElement('h3');
   heading.textContent='Infrastructure · RCL '+r.level+(r.planTick?' · plan tick '+r.planTick:' · estimated layout');
   const note=document.createElement('p');
   note.textContent='Only the next level reserves future tiles. Later locations are estimates. Actual placement follows traffic, access and reserve checks.';
   const select=document.createElement('select');
   select.setAttribute('aria-label','Infrastructure preview through controller level');
   for(let n=Math.min(8,r.level+1);n<=8;n++) {
     const o=document.createElement('option');
     o.value=n;o.textContent='Through RCL '+n+(n===r.level+1?' · next level':' · projection');
     select.append(o);
   }
   const map=document.createElement('canvas');
   map.width=800;map.height=800;map.style.maxWidth='680px';
   map.setAttribute('aria-label','Projected buildings on the current room map');
   const labels={extension:'E',tower:'T',storage:'B',link:'L',terminal:'M'};
   const palette={extension:'#ffe680',tower:'#ff8bd5',storage:'#ffac6e',link:'#7ce7ff',terminal:'#b6a3ff'};
   const summary=document.createElement('div');
   function render() {
     const ctx=map.getContext('2d');
     r.current.split('\n').forEach((row,y)=>Array.from(row).forEach((tile,x)=>{
       ctx.fillStyle=colors[tile]||'#777';ctx.fillRect(x*16,y*16,16,16);
     }));
     const chosen=r.infrastructure.filter(p=>p.level<=Number(select.value));
     ctx.font='bold 12px monospace';ctx.textAlign='center';
     for(const p of chosen) {
       ctx.fillStyle=palette[p.type];ctx.fillRect(p.x*16,p.y*16,16,16);
       ctx.fillStyle='#0c1622';ctx.fillText(labels[p.type],p.x*16+8,p.y*16+12);
     }
     summary.replaceChildren();
     for(const [type,label] of Object.entries(labels)) {
       const jobs=chosen.filter(p=>p.type===type);
       if(!jobs.length)continue;
       const line=document.createElement('p');
       line.textContent=label+' · '+type+' × '+jobs.length+'   '+jobs.map(p=>'('+p.x+', '+p.y+')').join(' ');
       summary.append(line);
     }
   }
   select.addEventListener('change',render);
   section.append(heading,note,select,document.createElement('br'),map,summary);
   render();
 }
 }catch(e){root.replaceChildren();status.textContent='Perimeter report unavailable: '+e.message}
};
