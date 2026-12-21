// Render recorded intents only; never select targets or calculate paths.
const colors = { miner:'#fcdc64', harvester:'#fcdc64', hauler:'#6aea99',
  repairer:'#d6b45c', worker:'#ff985b', builder:'#ff985b', upgrader:'#50e2ff', defender:'#ff405e', expedition:'#bc91ff', scout:'#bc91ff' };
const symbols = { build:'B', repair:'R', harvest:'H', transfer:'T', withdraw:'W',
  pickup:'P', upgrade:'U', upgradeController:'U', travel:'>', blocked:'!', idle:'-' };
function activity(c,tick){const a=c.memory?.__dashboardAction;return c.spawning?'Spawning':a?.tick!==tick?'Unreported':a.action==='travel'?(a.detail||'travel'):a.action||'Unreported';}
function valid(x,y) { return Number.isInteger(x) && Number.isInteger(y) && x>=0 && x<50 && y>=0 && y<50; }
// Event logs cover the preceding tick. Build progress is an energy proxy
// for unboosted builders. Ignore mineral harvest and unrelated event types.
function previousFlow(room,sources,tick) {
  if(typeof room.getEventLog!=='function'||!sources.length||
     typeof EVENT_HARVEST==='undefined'||typeof EVENT_BUILD==='undefined'||
     typeof EVENT_REPAIR==='undefined'||typeof EVENT_UPGRADE_CONTROLLER==='undefined')return null;
  let events;
  try { events=room.getEventLog(); } catch (_) { return null; }
  if(!Array.isArray(events)||events.length>150)return null;
  const ids=new Set(sources.map(s=>s.id));
  const flow={income:0,build:0,repair:0,upgrade:0,spawn:0};
  for(const {event,data} of events){
    if(!data)continue;
    if(event===EVENT_HARVEST&&ids.has(data.targetId))flow.income+=data.amount;
    if(event===EVENT_BUILD)flow.build+=data.amount;
    if(event===EVENT_REPAIR)flow.repair+=data.energySpent;
    if(event===EVENT_UPGRADE_CONTROLLER)flow.upgrade+=data.energySpent;
  }
  for(const row of room.memory?.spawnRefills||[])if(row.tick===tick-1)flow.spawn+=row.cost;
  if(!Object.values(flow).every(n=>Number.isFinite(n)&&n>=0))return null;
  flow.out=flow.spawn+flow.build+flow.repair+flow.upgrade;
  return flow;
}

function regionalRows(memory,tick) {
  return Object.entries(memory.neighbors||{}).filter(([name,r])=>
    /^[WE]\d+[NS]\d+$/.test(name)&&r&&r.tick<=tick&&tick-r.tick<=1500)
    .sort((a,b)=>Number(!!b[1].dangerous)-Number(!!a[1].dangerous)||b[1].tick-a[1].tick)
    .slice(0,3).map(([name,r])=>({name,age:tick-r.tick,risk:r.dangerous,
      label:(r.dangerous?'risk':r.mine?'owned':r.occupied?'occupied':r.frontier?'frontier':'observed')+
        ' · '+(Array.isArray(r.sources)?r.sources.length:'?')+' src'}));
}

let eta;
function draw(game, Visual, settings={mode:'full',opacity:0.95,overlays:{}}, allowance=.5) {
  if(settings.mode==='off')return 0;
  const alpha=settings.opacity;
  if(!alpha)return 0;
  const overlay=(name,base)=>settings.overlays[name]===false?0:alpha*base*(typeof settings.overlays[name]==='number'?settings.overlays[name]:1);
  if (!Visual || !game.cpu || typeof game.cpu.getUsed !== 'function') return null;
  const cpu=game.cpu, start=cpu.getUsed();
  const budget=Math.min(allowance,0.5, Math.max(0,(cpu.limit || 0)*0.8-start));
  if (budget<=0 || cpu.bucket<1000) return 0;
  const detailed=cpu.bucket>=5000 && settings.mode==='full';
  const mapped=new Set();
  const fullRooms=new Set();
  for(const room of Object.values(game.rooms||{})){
    if(room.controller?.my&&room.visual?.getSize?.()>448000)fullRooms.add(room.name);
  }
  const visuals=new Map(), labels=new Set(), targets=new Map(), cells=new Map(), taskGroups=new Map();
  if (settings.mode!=='simple' && overlay('hud',1)) for (const room of Object.values(game.rooms || {})) {
    if (cpu.getUsed()-start>=budget) break;
    if (fullRooms.has(room.name)||!room.controller?.my || !Number.isFinite(room.controller.level)) continue;
    const v=visuals.get(room.name)||new Visual(room.name);
    const m=room.memory||{}, c=room.controller, alpha=overlay('hud',1);
    const sample=m.economy?.samples?.slice(-1)[0];
    const fresh=sample && Number.isFinite(sample.tick) && sample.tick<=game.time && game.time-sample.tick<=100;
    const workers=Object.values(game.creeps||{}).filter(x=>x.memory?.home===room.name || x.room?.name===room.name);
    const general=workers.filter(x=>['worker','builder'].includes(x.memory?.role));
    // World uploads use flat module names. Node fixtures load a sibling file.
    if(!eta)eta=typeof Game==='undefined'?require('./rclEta'):require('rclEta');
    const rows=[
      room.name+' | RCL '+c.level+' | '+(m.economicPolicy?.state||'unknown'),
      'Controller '+(c.progressTotal>0?Math.floor(c.progress/c.progressTotal*100)+'%':'--'),
      eta.label(eta.estimate(m.economy?.samples,c,game.time)),
      'Spawn E '+(room.energyAvailable??'?')+'/'+(room.energyCapacityAvailable??'?'),
      'Workers '+general.length+' | spawning '+general.filter(x=>x.spawning).length,
      'CPU '+cpu.getUsed().toFixed(1)+'/'+cpu.limit+' | bucket '+cpu.bucket
    ];
    if(detailed){
      const bytes=sample?.performance?.memoryBytes;
      if(fresh&&Number.isFinite(bytes))rows.push('Memory '+(bytes/1048576).toFixed(2)+' MiB');
      rows.push('Sample '+(fresh?(game.time-sample.tick)+'t ago':'unavailable'));
      if(overlay('territory',1)){
        const intel=regionalRows(m,game.time);
        rows.push(...intel.map(r=>r.name+' '+r.label+' · '+r.age+'t'));
        const map=game.map?.visual;
        if(map?.text&&typeof RoomPosition!=='undefined'&&!(map.getSize?.()>960000)){
          for(const r of intel){
            if(mapped.has(r.name)||cpu.getUsed()-start>=budget)continue;
            mapped.add(r.name);
            map.text(r.label,new RoomPosition(25,24,r.name),{fontSize:5,
              color:r.risk?'#ff775d':'#8ddff5',opacity:overlay('territory',1)});
          }
        }
      }
    }
    const priority=c.ticksToDowngrade<3000?'Controller recovery':
      m.defensiveObjective?.tier==='emergency'?'Emergency defense':
      m.economicPolicy?.forecast?.deliveryRisk?'Delivery at risk':
      m.economicPolicy?.forecast?.miningRisk?'Mining at risk':
      m.controllerUpgradeBudget?.tick===game.time&&m.controllerUpgradeBudget.reason==='rcl4-progression'?'RCL4 progression':null;
    if(priority&&cpu.getUsed()-start<budget)v.text(priority,25,.65,{font:.52,color:'#fcdc64',backgroundColor:'#101827',opacity:alpha});
    v.rect(34,0.2,15.5,rows.length*0.72+0.4,{fill:'#101827',stroke:'#8194a8',opacity:alpha});
    for(let i=0;i<rows.length;i++){
      if(cpu.getUsed()-start>=budget)break;
      v.text(rows[i],34.4,0.85+i*0.72,{align:'left',font:0.53,color:i===0?'#fcdc64':'#ffffff',opacity:alpha});
    }
  }
  if(settings.mode!=='simple' && overlay('legend',1)) for(const room of Object.values(game.rooms||{})){
    if(cpu.getUsed()-start>=budget)break;
    if(fullRooms.has(room.name)||!room.controller?.my||!Number.isFinite(room.controller.level))continue;
    const v=visuals.get(room.name)||new Visual(room.name),alpha=overlay('legend',1);
    const groups=[['Miners',['miner','harvester']],['Haulers',['hauler']],['Workers',['worker','builder']],['Upgraders',['upgrader']],['Repairers',['repairer']],['Defenders',['defender']],['Scouts',['scout','expedition']]];
    const local=Object.values(game.creeps||{}).filter(c=>c.room?.name===room.name);
    const rows=[];
    for(const [name,roles] of groups.concat([['Other',[]]])){
      const members=local.filter(c=>roles.length?roles.includes(c.memory?.role):!groups.some(g=>g[1].includes(c.memory?.role)));
      if(!members.length)continue;
      const activities=new Map();
      for(const c of members){
        let task=activity(c,game.time);
        if(task==='idle'&&name==='Workers')task='IDLE workers';
        if(task==='idle'&&name==='Haulers')task='Hauler standby';
        activities.set(task,(activities.get(task)||0)+1);
      }
      rows.push([name,members.length,colors[roles[0]]||'#aaaaaa',true]);
      for(const [task,n] of activities)rows.push([task,n,task==='IDLE workers'?'#ffcf54':'#c3d2e2',false]);
    }
    if(!rows.length)continue;
    const shown=rows.slice(0,20);
    v.rect(.2,.2,10.5,1.1+shown.length*.57,{fill:'#101827',stroke:'#8194a8',opacity:alpha});
    v.text('WORKFORCE',.6,.85,{align:'left',font:.5,color:'#fcdc64',opacity:alpha});
    for(let i=0;i<shown.length&&cpu.getUsed()-start<budget;i++){
      const [name,n,color,role]=shown[i],y=1.46+i*.57;
      v.text(name.slice(0,22),role ? .6 : 1.35,y,{align:'left',font:role ? .48 : .43,color,opacity:alpha});
      v.text(String(n),10.1,y,{align:'right',font:.46,color,opacity:alpha});
    }
  }
  if(settings.mode!=='simple') for(const room of Object.values(game.rooms||{})){
    if(fullRooms.has(room.name)||cpu.getUsed()-start>=budget||!room.controller?.my||!Number.isFinite(room.controller.level))continue;
    const local=Object.values(game.creeps||{}).filter(c=>c.room?.name===room.name&&!c.spawning);
    const m=room.memory||{},v=visuals.get(room.name)||new Visual(room.name);
    const fresh=local.filter(c=>c.memory?.__dashboardAction?.tick===game.time);
    const idle=fresh.filter(c=>['worker','builder'].includes(c.memory.role)&&c.memory.__dashboardAction.action==='idle').length;
    const blocked=fresh.filter(c=>c.memory.__dashboardAction.action==='blocked').length;
    const alerts=[];
    if(idle)alerts.push(idle+' idle workers');
    if(blocked)alerts.push(blocked+' blocked creeps');
    if(local.length>fresh.length)alerts.push((local.length-fresh.length)+' unreported');
    if(room.controller.ticksToDowngrade<3000)alerts.push('Controller downgrade risk');
    if(cpu.bucket<5000)alerts.push('CPU bucket low');
    const ledger=m.defensiveBudget;
    const defense=overlay('defense',1)&&ledger?.tick===game.time;
    if(defense&&m.defensiveObjective?.tier==='emergency')alerts.unshift('Emergency defenses');
    if(detailed&&overlay('replacement',1)){
      const due=local.filter(c=>Number.isFinite(c.ticksToLive)&&c.ticksToLive<=100)
        .sort((a,b)=>a.ticksToLive-b.ticksToLive);
      for(const c of due.slice(0,3))alerts.push((c.memory.role||'creep')+' · '+c.ticksToLive+'t left');
      if(due.length>3)alerts.push('+'+(due.length-3)+' more expiring');
    }
    if(overlay('alerts',1)&&cpu.getUsed()-start<budget&&(alerts.length||defense)){
      const rows=alerts.length?['ALERTS',...alerts]:[];
      if(defense)rows.push('DEFENSE · '+(m.defensiveObjective?.tier||'monitor'),
        'Credit '+Math.floor(ledger.balance??0)+'   Spent '+(ledger.spent??'--'));
      v.rect(34,49-rows.length*0.65,15.5,rows.length*0.65+0.5,{fill:'#101827',stroke:'#8194a8',opacity:overlay('alerts',1)});
      for(let i=0;i<rows.length&&cpu.getUsed()-start<budget;i++)v.text(rows[i],34.4,49-(rows.length-1-i)*0.65,{align:'left',font:0.48,color:i===0||alerts.length?'#ffcf54':'#6aea99',opacity:overlay('alerts',1)});
    }
    if(cpu.getUsed()-start>=budget)break;
    const sources=detailed && typeof FIND_SOURCES!=='undefined' && room.find &&
      (overlay('sources',1)||overlay('energy',1))?room.find(FIND_SOURCES).slice(0,3):[];
    if(overlay('energy',1)&&cpu.getUsed()-start<budget){
      const u=m.controllerUpgradeBudget,d=m.defensiveBudget,r=m.roadConstruction;
      const harvest=fresh.map(c=>c.memory.__dashboardAction).filter(a=>a.action==='harvest'&&Number.isFinite(a.energyAmount));
      const flow=previousFlow(room,sources,game.time);
      const rows=flow?['LAST TICK · TRACKED ENERGY',
        'Harvest +'+flow.income+'   Out est. '+flow.out,
        'Spawn '+flow.spawn+'   Build est. '+flow.build,
        'Repair '+flow.repair+'   Upgrade '+flow.upgrade]:
        ['ENERGY / CURRENT TICK','Harvest est. '+(harvest.length?harvest.reduce((n,a)=>n+a.energyAmount,0):'--')];
      if(flow)rows.push('CURRENT ALLOCATION');
      rows.push('Upgrade spent '+(u?.tick===game.time?u.spent??'--':'--'),'Upgrade budget '+(u?.tick===game.time?u.budget??'--':'--'));
      if(r?.tick===game.time)rows.push('Road spent '+r.spent+'   Credit '+r.balance);
      if(m.infrastructureMaintenance?.tick===game.time)rows.push('Repair credit '+m.infrastructureMaintenance.balance);
      if(!overlay('alerts',1)||!d||!overlay('defense',1))rows.push('Defense spent '+(d?.tick===game.time?d.spent??'--':'--'));
      if(!flow)rows.push('Spawn / build / repair: --');
      v.rect(.2,49-rows.length*.65,15,rows.length*.65+.5,{fill:'#101827',stroke:'#8194a8',opacity:overlay('energy',1)});
      for(let i=0;i<rows.length&&cpu.getUsed()-start<budget;i++)v.text(rows[i],.6,49-(rows.length-1-i)*.65,
        {align:'left',font:.48,color:i===0||rows[i]==='CURRENT ALLOCATION'?'#fcdc64':'#ffffff',opacity:overlay('energy',1)});
    }
    if(overlay('sources',1))for(const s of sources){
      if(cpu.getUsed()-start>=budget)break;
      if(!s.pos||!Number.isFinite(s.ticksToRegeneration))continue;
      v.text('+'+s.ticksToRegeneration+'t',s.pos.x,s.pos.y-.58,{font:.4,color:'#ffdf7a',backgroundColor:'#101827',opacity:overlay('sources',1)});
    }
  }
  let count=0;
  for (const name in game.creeps) {
    if (count>=100 || cpu.getUsed()-start>=budget) break;
    const c=game.creeps[name], p=c.pos, m=c.memory || {};
    if (fullRooms.has(c.room?.name)||!p || !valid(p.x,p.y) || !c.room || !c.room.controller || !c.room.controller.my) continue;
    if (!visuals.has(c.room.name)) visuals.set(c.room.name,new Visual(c.room.name));
    const v=visuals.get(c.room.name), color=colors[m.role] || '#aaaaaa';
    const a=m.__dashboardAction;
    const fresh=a && a.tick===game.time;
    if(overlay('workers',1))v.circle(p.x,p.y,{radius:0.42,fill:'transparent',stroke:color,strokeWidth:0.11,opacity:overlay('workers',0.74)});
    if (fresh && settings.mode!=='simple' && overlay('objectives',1)>0) {
      const cell=c.room.name+':'+Math.floor(p.x/5)+':'+Math.floor(p.y/5);
      const crowded=cells.has(cell);
      cells.set(cell,true);
      const idleWorker=a.action==='idle'&&['worker','builder'].includes(m.role);
      const standby=a.action==='idle'&&m.role==='hauler';
      if(idleWorker&&!c.spawning){
        v.text('×',p.x,p.y+0.17,{font:0.65,color:'#ffcf54',opacity:overlay('objectives',1)});
        const stats=m.__idleStats;
        if(detailed && !crowded && stats?.last===game.time && cpu.getUsed()-start<budget*0.8)
          v.text((stats.reason||'unspecified').slice(0,24)+' '+(game.time-stats.since+1)+'t / '+stats.episodes+'x',p.x,p.y+0.8,{font:0.35,color:'#ffcf54',backgroundColor:'#101827',opacity:overlay('objectives',1)});
      }
      const symbol=idleWorker?'IDLE':standby?'STBY':symbols[a.action==='travel'?a.detail:a.action] || symbols[a.action] || '?';
      const labelColor=idleWorker?'#ffcf54':standby?'#a0aaa8':color;
      const taskKey=JSON.stringify([cell,color,activity(c,game.time),a.targetId||'']);
      const task=taskGroups.get(taskKey);
      if(task){task.count++;task.x+=p.x;task.y+=p.y;}
      else taskGroups.set(taskKey,{v,color:labelColor,symbol,count:1,x:p.x,y:p.y});
      // Only resolve a target in the same room; unknown coordinates are not guessed.
      const target=a.targetId && typeof game.getObjectById==='function' && game.getObjectById(a.targetId);
      const q=target && target.pos;
      if (q && q.roomName===p.roomName && valid(q.x,q.y)) {
        const connection=taskGroups.get(taskKey);
        if(connection){connection.q=q;connection.crowded=crowded||connection.count>1;}
        const targetKey=c.room.name+':'+a.targetId;
        const group=targets.get(targetKey);
        if(group)group.count++;
        else {targets.set(targetKey,{v,q,color,count:1});v.circle(q.x,q.y,{radius:0.3,fill:'transparent',stroke:color,opacity:overlay('objectives',0.74)});}
        // Highlight selected construction objectives, not hypothetical priorities.
        if (detailed && (a.action==='build' || (a.action==='travel' && a.detail==='build')) &&
            Number.isFinite(target.progressTotal) && target.progressTotal>0) {
          const key='site:'+a.targetId;
          if (!labels.has(key)) {
            labels.add(key);
            const progress=Math.max(0,Math.min(100,Math.floor(100*target.progress/target.progressTotal)));
            if (Number.isFinite(progress)) v.text('BUILD '+progress+'%',q.x,q.y-0.55,{font:0.4,color:'#ff985b',backgroundColor:'#101827',opacity:overlay('objectives',1)});
          }
        }
      }
      const key=c.room.name+':'+Math.floor(p.x/5)+':'+Math.floor(p.y/2);
      if (detailed && a.action==='blocked' && !crowded && !labels.has(key)) {
        labels.add(key);
        v.text([a.action,a.detail || a.targetType].filter(Boolean).join(': ').slice(0,40),p.x,p.y-0.65,{font:0.4,color,backgroundColor:'#101827',opacity:overlay('objectives',1)});
      }
    }
    count++;
  }
  for(const g of taskGroups.values()){
    if(cpu.getUsed()-start>=budget)break;
    if(!g.q)continue;
    const p={x:g.x/g.count,y:g.y/g.count},q=g.q,v=g.v,color=g.color,crowded=g.crowded;
        const dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);
        if (d>0.5 && overlay('arrows',1)) {
          const ux=dx/d,uy=dy/d,ex=q.x-ux*0.25,ey=q.y-uy*0.25;
          const bend=Math.min(3,d*0.32), mx=(p.x+ex)/2-uy*bend,my=(p.y+ey)/2+ux*bend;
          const points=[[p.x,p.y]];
          for(let i=1;i<=8;i++){const t=i/8,k=1-t;points.push([k*k*p.x+2*k*t*mx+t*t*ex,k*k*p.y+2*k*t*my+t*t*ey]);}
          v.poly(points,{stroke:color,strokeWidth:0.12,fill:'transparent',opacity:overlay('arrows',crowded?0.75:0.95),lineStyle:'solid'});
          const heads=detailed && cpu.getUsed()-start<budget*0.6?Math.min(6,Math.max(1,Math.floor(d/4)+1)):1;
          // Destination first; additional chevrons yield to the existing CPU budget.
          for(let i=0;i<heads;i++){
            if(cpu.getUsed()-start>=budget)break;
            const t=1-i/heads,k=1-t;
            const x=k*k*p.x+2*k*t*mx+t*t*ex,y=k*k*p.y+2*k*t*my+t*t*ey;
            const dx=k*(mx-p.x)+t*(ex-mx),dy=k*(my-p.y)+t*(ey-my);
            const tangent=Math.hypot(dx,dy)||1,tx=dx/tangent,ty=dy/tangent;
            const length=i===0?0.45:0.35,wing=i===0?0.23:0.19;
            const style={color,width:0.12,opacity:overlay('arrows',0.95)};
            v.line(x,y,x-tx*length-ty*wing,y-ty*length+tx*wing,style);
            v.line(x,y,x-tx*length+ty*wing,y-ty*length-tx*wing,style);
          }
        }

  }
  for(const g of taskGroups.values()){
    if(cpu.getUsed()-start>=budget)break;
    g.v.text(g.symbol+(g.count>1?' ×'+g.count:''),g.x/g.count+0.32,g.y/g.count-0.23,{font:0.4,color:g.color,opacity:overlay('objectives',0.74)});
  }
  for(const {v,q,color,count} of targets.values()){
    if(cpu.getUsed()-start>=budget)break;
    if(count>1)v.text(String(count),q.x+0.38,q.y-0.35,{font:0.38,color,opacity:overlay('objectives',0.85)});
  }
  // Draw actual defensive objectives within the same CPU budget.
  if (overlay('defense',1)>0) for (const room of Object.values(game.rooms || {})) {
    if (cpu.getUsed()-start>=budget) break;
    if (fullRooms.has(room.name)||!room.controller?.my || !Array.isArray(room.fortDefenses)) continue;
    const v=visuals.get(room.name)||new Visual(room.name);
    const objective=room.memory?.defensiveObjective;
    const ledger=room.memory?.defensiveBudget;
    for (const s of room.fortDefenses.slice(0,100)) {
      if (cpu.getUsed()-start>=budget) break;
      const p=s.pos;
      if (!p || !valid(p.x,p.y)) continue;
      const active=objective?.id===s.id;
      if (settings.mode==='simple'&&!active) continue;
      const bands=room.fortBands;
      if(!bands)continue;
      const goal=Math.min(s.hitsMax,active?objective.goal:bands.routine.stop);
      const color=s.hits<Math.min(s.hitsMax,bands.emergency.start)?'#ff405e':s.hits<Math.min(s.hitsMax,bands.routine.start)?'#fcdc64':'#6aea99';
      const ratio=Math.max(0,Math.min(1,s.hits/Math.max(1,goal)));
      const opacity=overlay('defense',1);
      v.line(p.x-0.42,p.y+0.42,p.x-0.42+0.84*ratio,p.y+0.42,{color,width:active?0.12:0.08,opacity});
    }
    if (detailed && ledger && (ledger.tick===undefined||ledger.tick===game.time) &&
        !overlay('alerts',1) && !overlay('energy',1) && cpu.getUsed()-start<budget)
      v.text('Defense E: '+Math.floor(ledger.balance||0)+' | spent: '+(ledger.spent||0),25,3.4,{font:0.5,color:'#fcdc64',opacity:overlay('defense',1)});
  }
  // A single sampled line below the defense ledger. Keep expiring parts out
  // of coverage and show the most recent observed activation separately.
  if (detailed && overlay('workforce',1)) for (const [name,v] of visuals) {
    if (cpu.getUsed()-start>=budget) break;
    const memory=game.rooms?.[name]?.memory;
    const samples=memory?.economy?.samples;
    const sample=Array.isArray(samples) && samples[samples.length-1];
    const demand=sample?.workforceDemand, miners=demand?.miners?.sources, h=demand?.haulers;
    if (!Number.isInteger(sample?.tick) || sample.tick>game.time || game.time-sample.tick>100 ||
        !Array.isArray(miners) || !miners.length || miners.length>3 || !h) continue;
    const known=n=>Number.isSafeInteger(n)&&n>=0;
    if (!miners.every(s=>s && [s.activeWork,s.spawningWork,s.requiredWork].every(known)) ||
        ![h.activeCarry,h.spawningCarry].every(known)) continue;
    const slots=miners.map(s=>(s.activeWork+s.spawningWork)+'/'+s.requiredWork);
    const carry=h.activeCarry+h.spawningCarry;
    const gap=miners.some(s=>s.activeWork+s.spawningWork<s.requiredWork) ||
      (known(h.requiredCarry) && carry<h.requiredCarry);
    let label='WORK '+slots.join(' · ')+'   CARRY '+carry+'/'+(known(h.requiredCarry)?h.requiredCarry:'?');
    const rows=memory.spawnRefills;
    if (Array.isArray(rows)) for (let i=rows.length-1;i>=Math.max(0,rows.length-12);i--) {
      const row=rows[i];
      if (!row || !['miner','hauler'].includes(row.role) || !known(row.tick) || row.tick>game.time) continue;
      if (game.time-row.tick<=500) label+='   '+row.role+' '+(known(row.activeAfter)?
        'active +'+row.activeAfter+'t':'requested');
      break;
    }
    v.text(label,25,2.75,{font:0.48,color:gap?'#ffb65e':'#98e2ec',
      backgroundColor:'#101827',opacity:overlay('workforce',1)});
  }
  // Reuse sampled logistics and actual assignments, not a second planning pass.
  if (detailed && overlay('logistics',1)) for (const [roomName,v] of visuals) {
    if (cpu.getUsed()-start>=budget) break;
    const room=game.rooms && game.rooms[roomName];
    const samples=room && room.memory && room.memory.economy && room.memory.economy.samples;
    const sample=Array.isArray(samples) && samples[samples.length-1];
    if (!sample || game.time-sample.tick>100) continue;
    const logistics=sample.logistics || {};
    for (const pile of (logistics.droppedPiles || []).slice(0,6)) {
      if (cpu.getUsed()-start>=budget) break;
      if (valid(pile.x,pile.y) && pile.amount>=100) {
        v.text('E '+pile.amount,pile.x,pile.y+0.6,{font:0.4,color:'#fcdc64',opacity:overlay('logistics',1)});
      }
    }
    for (const stock of (sample.sourceStocks || []).slice(0,3)) {
      if (cpu.getUsed()-start>=budget) break;
      for (const item of (stock.containers || []).slice(0,3)) {
        if (cpu.getUsed()-start>=budget) break;
        const target=game.getObjectById(item.id);
        const q=target && target.pos;
        if (!q || q.roomName!==roomName || !valid(q.x,q.y)) continue;
        v.rect(q.x-0.32,q.y-0.32,0.64,0.64,{fill:'transparent',stroke:'#fcdc64',opacity:overlay('logistics',0.7)});
        if (item.capacity>0 && item.energy>=item.capacity*0.9)
          v.text('FULL',q.x,q.y+0.7,{font:0.4,color:'#ff985b',opacity:overlay('logistics',1)});
      }
    }
  }
  return cpu.getUsed()-start;
}
module.exports={draw};
