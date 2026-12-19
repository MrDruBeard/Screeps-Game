'use strict';
const {archive,bridge,collector} = require('./read-bridge');
async function benchmark(sha,n=30) {
  const read=archive(sha), raw=read(), room=JSON.parse(raw).rooms[0].room;
  const cached=bridge({backup:read});
  const mock=collector(async()=>({status:200,digest:raw}));
  const result={sha,digestBytes:Buffer.byteLength(raw)};
  for (const [name,make] of Object.entries({
    localGit:()=>bridge({backup:read}),cached:()=>cached,fixture:()=>bridge({primary:mock})
  })) {
    const times=[], start=process.cpuUsage();
    let bytes=0;
    for(let i=0;i<n;i++) {
      const before=performance.now();
      const response=await make()({kind:'room',room}).catch(()=>null);
      if(!response) continue;
      bytes=Buffer.byteLength(JSON.stringify(response));
      times.push(performance.now()-before);
    }
    const cpu=process.cpuUsage(start);
    times.sort((a,b)=>a-b);
    const percentile=p=>Number(times[Math.ceil(times.length*p)-1]?.toFixed(3));
    result[name]={n,success:times.length,bytes,p50ms:percentile(.5),p95ms:percentile(.95),
      parentCpuMsPerRequest:(cpu.user+cpu.system)/1000/n};
  }
  return result;
}
if(require.main===module) benchmark(process.argv[2]).then(console.log);
