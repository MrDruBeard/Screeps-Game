// Publish only the selected public summary and deduplicated movement, never Memory archives.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const dir=process.argv[2],dst=process.argv[3];
const seen=new Map(),layouts=new Map(),anchors=[];
let snapshot;
// Select by capture time instead of a fixed count. Keep an extra hour
// and a preceding anchor for interpolation across the left boundary.
const files=fs.readdirSync(dir).filter(n=>n.endsWith('.summary.json')).sort();
const fileTime=file=>Date.parse(file.slice(0,24).replace(/T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z/,'T$1:$2:$3.$4Z'));
const from=files.length?fileTime(files.at(-1))-9*3600000:0;
const previous=files.findLastIndex(file=>fileTime(file)<from);
for(const file of files.slice(Math.max(0,previous))){
 const s=JSON.parse(fs.readFileSync(path.join(dir,file))),r=s.rooms?.find(r=>r.room==='W19N23'),w=r?.layout;
 if(!w?.creepFrames?.length||!r.controller||!r.workforce?.roles||!r.economyHistory?.length||!r.traffic?.tiles)continue;
 const end=w.creepFrames.at(-1).tick;
 if(!anchors.length||end>anchors.at(-1)[0])anchors.push([end,Date.parse(s.capturedAt)]);
 if(!layouts.has(w.tick))layouts.set(w.tick,{tick:w.tick,sites:w.sites||[],structures:w.structures});
 for(const f of w.creepFrames)if(!seen.has(f.tick))seen.set(f.tick,f);
 if(r.logistics)snapshot=s;
}
if(!snapshot||!anchors.length)throw Error('No compatible public summaries');
if(anchors.length===1)anchors.unshift([anchors[0][0]-1,anchors[0][1]-4000]);
const cutoff=anchors.at(-1)[1]-9*3600000;
while(anchors.length>2&&anchors[1][1]<cutoff)anchors.shift();
const recordings={anchors,layouts:[...layouts.values()].sort((a,b)=>a.tick-b.tick),frames:[...seen.values()].filter(f=>f.tick>=anchors[0][0]-300).sort((a,b)=>a.tick-b.tick)};
// Publish advisory geometry separately for the planning tab; never issue game intents.
const {report}=require('../scripts/fortification-report');
let perimeter;
try {
 const layout=snapshot.rooms.find(r=>r.room==='W19N23').layout;
 perimeter={...report(layout,'W19N23'),capturedAt:snapshot.capturedAt,room:'W19N23'};
} catch {
 perimeter={status:'blocked',reason:'Archive geometry unavailable or invalid',capturedAt:snapshot.capturedAt};
}
const home=snapshot.rooms.find(r=>r.room==='W19N23');
if(perimeter.current && home.layout.structures.some(s=>s.type==='spawn'&&s.x===25&&s.y===17)) {
  perimeter.level=home.controller.level;
  const live=home.infrastructure?.level===perimeter.level ? home.infrastructure.footprints : null;
  const projected={...home.layout,sites:[...(home.layout.sites||[]),...(live||[])]};
  const forecast=require('../src/infrastructure').advisory(projected,perimeter.level,home.traffic.tiles);
  perimeter.infrastructure=live ? live.concat(forecast.filter(p=>p.stage==='outlook')) : forecast;
  perimeter.planTick=live ? home.infrastructure.tick : null;
}
fs.writeFileSync(path.join(path.dirname(dst),'perimeter.json'),JSON.stringify(perimeter));
// Earlier archives can still contain the retired regional perimeter estimate.
for(const room of snapshot.rooms)if(room.regional)delete room.regional.ringTiles;
fs.writeFileSync(dst,z.gzipSync(JSON.stringify({snapshot,recordings})));
