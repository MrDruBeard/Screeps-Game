(function(root,factory){
 const api=factory();
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 if(root)root.ScreepsNorthStar=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const SOURCE='https://raw.githubusercontent.com/MrDruBeard/Screeps-Game/main/docs/DEVELOPMENT_NORTH_STAR.md';
 const rank={done:0,active:1,planned:2};
 const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const clean=value=>String(value||'').replace(/\*\*/g,'').replace(/\*/g,'').replace(/`/g,'').trim();
 function parseMarkdown(markdown){
  const sections=[];let section=null,group=null,order=0;
  const ensureSection=()=>{if(!section){section={title:'Project checklist',groups:[]};sections.push(section);}return section;};
  const ensureGroup=()=>{ensureSection();if(!group){group={title:'General',items:[]};section.groups.push(group);}return group;};
  for(const line of String(markdown||'').split(/\r?\n/)){
   const heading=line.match(/^(#{2,6})\s+(.+?)\s*#*$/);
   if(heading){
    const level=heading[1].length,title=clean(heading[2]);
    if(level===2){section={title,groups:[]};sections.push(section);group=null;}
    else{ensureSection();group={title,items:[]};section.groups.push(group);}
    continue;
   }
   const item=line.match(/^\s*[-*]\s+\[([ xX~>])\]\s+(.+?)\s*$/);
   if(!item)continue;
   const marker=item[1].toLowerCase(),state=marker==='x'?'done':marker==='~'||marker==='>'?'active':'planned';
   ensureGroup().items.push({title:clean(item[2]),state,order:order++});
  }
  for(const s of sections)for(const g of s.groups)g.items.sort((a,b)=>rank[a.state]-rank[b.state]||a.order-b.order);
  return sections.map(s=>({...s,groups:s.groups.filter(g=>g.items.length)})).filter(s=>s.groups.length);
 }
 function render(markdown,summary,content,updated){
  const sections=parseMarkdown(markdown),items=sections.flatMap(s=>s.groups.flatMap(g=>g.items));
  const counts={done:items.filter(i=>i.state==='done').length,active:items.filter(i=>i.state==='active').length,planned:items.filter(i=>i.state==='planned').length};
  if(summary)summary.innerHTML=[
   ['Completed',counts.done],['In progress',counts.active],['Planned',counts.planned],['Total',items.length]
  ].map(([label,value])=>'<div class="card northstar-stat"><strong>'+value+'</strong><span>'+label+'</span></div>').join('');
  if(updated)updated.textContent='Canonical GitHub roadmap · '+items.length+' checklist items';
  if(content)content.innerHTML=sections.map(s=>'<section class="section northstar-section"><div class="section-head"><h3>'+escapeHtml(s.title)+'</h3><small>'+s.groups.reduce((n,g)=>n+g.items.length,0)+' items</small></div>'+s.groups.map(g=>'<article class="roadmap-card northstar-group"><h4>'+escapeHtml(g.title)+'</h4>'+g.items.map(i=>'<div class="roadmap-item"><span class="roadmap-mark '+i.state+'">'+(i.state==='done'?'✓':i.state==='active'?'◷':'·')+'</span><div><strong>'+escapeHtml(i.title)+'</strong><small>'+(i.state==='done'?'Complete':i.state==='active'?'In progress':'Planned')+'</small></div></div>').join('')+'</article>').join('')+'</section>').join('');
  return {sections,counts,total:items.length};
 }
 async function load(summary,content,updated){
  if(content)content.innerHTML='<div class="loading">Loading the canonical North Star from GitHub…</div>';
  try{
   const response=await fetch(SOURCE+'?v='+Date.now(),{cache:'no-store'});
   if(!response.ok)throw new Error('GitHub returned HTTP '+response.status);
   const markdown=await response.text();
   const result=render(markdown,summary,content,updated);
   if(!result.total)throw new Error('No checklist items were found in the North Star document.');
   return result;
  }catch(error){
   if(updated)updated.textContent='Could not load the live roadmap';
   if(content)content.innerHTML='<div class="error"><strong>North Star unavailable</strong><p>'+escapeHtml(error.message||error)+'</p><a href="https://github.com/MrDruBeard/Screeps-Game/blob/main/docs/DEVELOPMENT_NORTH_STAR.md" target="_blank" rel="noopener">Open the canonical document on GitHub</a></div>';
   return null;
  }
 }
 return {parseMarkdown,render,load};
});
