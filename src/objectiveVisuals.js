// Render recorded intents only; never select targets or calculate paths.
const colors = { miner:'#fcdc64', harvester:'#fcdc64', hauler:'#6aea99',
  repairer:'#d6b45c', builder:'#ff985b', upgrader:'#50e2ff', defender:'#ff405e', expedition:'#bc91ff' };
const symbols = { build:'B', repair:'R', harvest:'H', transfer:'T', withdraw:'W',
  pickup:'P', upgrade:'U', upgradeController:'U', travel:'>', blocked:'!', idle:'-' };
function valid(x,y) { return Number.isInteger(x) && Number.isInteger(y) && x>=0 && x<50 && y>=0 && y<50; }
function draw(game, Visual, settings={mode:'full',opacity:0.7,overlays:{}}) {
  if(settings.mode==='off')return 0;
  const alpha=settings.opacity;
  const overlay=(name,base)=>settings.overlays[name]===false?0:alpha*base*(typeof settings.overlays[name]==='number'?settings.overlays[name]:1);
  if (!Visual || !game.cpu || typeof game.cpu.getUsed !== 'function') return null;
  const cpu=game.cpu, start=cpu.getUsed();
  const budget=Math.min(0.5, Math.max(0,(cpu.limit || 0)*0.8-start));
  if (budget<=0 || cpu.bucket<1000) return 0;
  const detailed=cpu.bucket>=5000 && settings.mode==='full';
  const visuals=new Map(), labels=new Set();
  let count=0;
  for (const name in game.creeps) {
    if (count>=100 || cpu.getUsed()-start>=budget) break;
    const c=game.creeps[name], p=c.pos, m=c.memory || {};
    if (!p || !valid(p.x,p.y) || !c.room || !c.room.controller || !c.room.controller.my) continue;
    if (!visuals.has(c.room.name)) visuals.set(c.room.name,new Visual(c.room.name));
    const v=visuals.get(c.room.name), color=colors[m.role] || '#aaaaaa';
    const a=m.__dashboardAction;
    const fresh=a && a.tick===game.time;
    v.circle(p.x,p.y,{radius:0.42,fill:'transparent',stroke:color,strokeWidth:0.05,opacity:overlay('workers',1)});
    if (fresh && settings.mode!=='simple' && overlay('objectives',1)>0) {
      const symbol=symbols[a.action] || '?';
      v.text(symbol,p.x,p.y+0.18,{font:0.4,color});
      // Only resolve a target in the same room; unknown coordinates are not guessed.
      const target=a.targetId && typeof game.getObjectById==='function' && game.getObjectById(a.targetId);
      const q=target && target.pos;
      if (q && q.roomName===p.roomName && valid(q.x,q.y)) {
        const dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);
        if (d>0.5) {
          const ux=dx/d,uy=dy/d,ex=q.x-ux*0.25,ey=q.y-uy*0.25;
          v.line(p.x,p.y,ex,ey,{color,opacity:overlay('arrows',0.36),lineStyle:'dashed'});
          v.line(ex,ey,ex-ux*0.3-uy*0.15,ey-uy*0.3+ux*0.15,{color,opacity:overlay('arrows',0.36)});
          v.line(ex,ey,ex-ux*0.3+uy*0.15,ey-uy*0.3-ux*0.15,{color,opacity:overlay('arrows',0.36)});
        }
        v.circle(q.x,q.y,{radius:0.3,fill:'transparent',stroke:color});
        // Highlight selected construction objectives, not hypothetical priorities.
        if (detailed && (a.action==='build' || (a.action==='travel' && a.detail==='build')) &&
            Number.isFinite(target.progressTotal) && target.progressTotal>0) {
          const key='site:'+a.targetId;
          if (!labels.has(key)) {
            labels.add(key);
            const progress=Math.max(0,Math.min(100,Math.floor(100*target.progress/target.progressTotal)));
            if (Number.isFinite(progress)) v.text('BUILD '+progress+'%',q.x,q.y-0.55,{font:0.4,color:'#ff985b',backgroundColor:'#101827'});
          }
        }
      }
      // Native moveTo cache is optional and undocumented; fail closed on unknown formats.
      const move=m._move;
      if (detailed && a.action==='travel' && q && q.roomName===p.roomName &&
          move && move.room===p.roomName && move.dest && move.dest.room===p.roomName &&
          move.dest.x===q.x && move.dest.y===q.y && typeof move.path==='string' &&
          /^[0-9]{4}[1-8]{1,50}$/.test(move.path) &&
          typeof Room!=='undefined' && typeof Room.deserializePath==='function') {
        try {
          const steps=Room.deserializePath(move.path);
          const index=steps.findIndex(step=>step.x===p.x && step.y===p.y);
          if (index>=0) {
            const points=steps.slice(index,index+16).filter(step=>valid(step.x,step.y));
            if (points.length>1) v.poly(points.map(step=>[step.x,step.y]),{stroke:color,opacity:overlay('paths',0.4),lineStyle:'dotted'});
          }
        } catch (_) { /* Ignore incompatible cache formats. */ }
      }
      const key=c.room.name+':'+Math.floor(p.x/5)+':'+Math.floor(p.y/2);
      if (detailed && !labels.has(key)) {
        labels.add(key);
        v.text([a.action,a.detail || a.targetType].filter(Boolean).join(': ').slice(0,40),p.x,p.y-0.65,{font:0.4,color,backgroundColor:'#101827'});
      }
    }
    count++;
  }
  // Draw actual defensive objectives within the same CPU budget.
  if (overlay('defense',1)>0) for (const room of Object.values(game.rooms || {})) {
    if (cpu.getUsed()-start>=budget) break;
    if (!room.controller?.my || !Array.isArray(room.fortDefenses)) continue;
    const v=visuals.get(room.name)||new Visual(room.name);
    const objective=room.memory?.defensiveObjective;
    const ledger=room.memory?.defensiveBudget;
    for (const s of room.fortDefenses.slice(0,100)) {
      if (cpu.getUsed()-start>=budget) break;
      const p=s.pos;
      if (!p || !valid(p.x,p.y)) continue;
      const active=objective?.id===s.id;
      if (settings.mode==='simple'&&!active) continue;
      const bands=require('defensivePolicy').repairBands(room.controller.level,'constrained',false,s.hitsMax);
      const goal=active?objective.goal:bands.routine.stop;
      const color=s.hits<bands.emergency.start?'#ff405e':s.hits<bands.routine.start?'#fcdc64':'#6aea99';
      const ratio=Math.max(0,Math.min(1,s.hits/Math.max(1,goal)));
      const opacity=overlay('defense',1);
      v.line(p.x-0.42,p.y+0.42,p.x-0.42+0.84*ratio,p.y+0.42,{color,width:0.08,opacity});
      if (active) {
        v.rect(p.x-0.46,p.y-0.46,0.92,0.92,{fill:'transparent',stroke:color,opacity});
        if (settings.mode!=='simple') v.text(objective.tier+' '+Math.floor(s.hits/1000)+'k/'+Math.ceil(goal/1000)+'k',p.x,p.y-0.55,{font:0.35,color,opacity});
      } else if (detailed) v.text(Math.floor(s.hits/1000)+'k',p.x,p.y-0.32,{font:0.3,color,opacity});
    }
    if (detailed && ledger && cpu.getUsed()-start<budget)
      v.text('Defense E: '+Math.floor(ledger.balance||0)+' | spent: '+(ledger.spent||0),25,1,{font:0.5,color:'#fcdc64',opacity:overlay('defense',1)});
  }
  // Reuse sampled logistics and actual assignments, not a second planning pass.
  if (detailed) for (const [roomName,v] of visuals) {
    if (cpu.getUsed()-start>=budget) break;
    const room=game.rooms && game.rooms[roomName];
    const samples=room && room.memory && room.memory.economy && room.memory.economy.samples;
    const sample=Array.isArray(samples) && samples[samples.length-1];
    if (!sample || game.time-sample.tick>100) continue;
    const logistics=sample.logistics || {};
    for (const pile of (logistics.droppedPiles || []).slice(0,6)) {
      if (cpu.getUsed()-start>=budget) break;
      if (valid(pile.x,pile.y) && pile.amount>=100) {
        v.text('E '+pile.amount,pile.x,pile.y+0.6,{font:0.4,color:'#fcdc64'});
      }
    }
    for (const stock of (sample.sourceStocks || []).slice(0,3)) {
      if (cpu.getUsed()-start>=budget) break;
      for (const item of (stock.containers || []).slice(0,3)) {
        if (cpu.getUsed()-start>=budget) break;
        const target=game.getObjectById(item.id);
        const q=target && target.pos;
        if (!q || q.roomName!==roomName || !valid(q.x,q.y)) continue;
        v.rect(q.x-0.32,q.y-0.32,0.64,0.64,{fill:'transparent',stroke:'#fcdc64',opacity:0.7});
        if (item.capacity>0 && item.energy>=item.capacity*0.9)
          v.text('FULL',q.x,q.y+0.7,{font:0.4,color:'#ff985b'});
      }
    }
  }
  return cpu.getUsed()-start;
}
module.exports={draw};
