// Publish only the selected public summary and deduplicated movement, never Memory archives.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const dir=process.argv[2],dst=process.argv[3];
const seen=new Map(),layouts=new Map(),anchors=[];
let snapshot;
for(const file of fs.readdirSync(dir).filter(n=>n.endsWith('.summary.json')).sort().slice(-100)){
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
fs.writeFileSync(dst,z.gzipSync(JSON.stringify({snapshot,recordings})));
