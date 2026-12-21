function estimate(samples,controller,tick){
  if(!controller || controller.level>=8)return {status:'max'};
  if(!Number.isFinite(controller.progress)||!(controller.progressTotal>0))return {status:'calculating'};
  const rows=(Array.isArray(samples)?samples.slice(-12):[]).filter(s=>s.controller?.level===controller.level&&s.controller.progressTotal===controller.progressTotal&&Number.isFinite(s.controller.progress)&&Number.isFinite(s.tick)&&Number.isFinite(s.capturedAtMs)&&s.tick<=tick);
  const last=rows[rows.length-1];
  if(!last||tick-last.tick>150)return {status:'calculating'};
  function window(target){
    const first=rows.find(s=>last.tick-s.tick>=target);
    if(!first)return null;
    // Choose closest qualifying sample, not oldest.
    const start=rows.filter(s=>last.tick-s.tick>=target).pop();
    const dt=last.tick-start.tick, ms=last.capturedAtMs-start.capturedAtMs;
    const gain=last.controller.progress-start.controller.progress;
    if(dt>target+150||ms<=0||gain<0)return null;
    return {rate:gain/dt,seconds:ms/1000/dt};
  }
  const short=window(200),long=window(1000);
  if(!short)return {status:'calculating'};
  if(short.rate===0)return {status:'stalled'};
  const rate=long?short.rate*.65+long.rate*.35:short.rate;
  const seconds=long?short.seconds*.65+long.seconds*.35:short.seconds;
  const ticks=Math.ceil(Math.max(0,controller.progressTotal-controller.progress)/rate);
  const confidence=long&&Math.abs(short.rate-long.rate)/Math.max(short.rate,long.rate)<=.25&&Math.abs(short.seconds-long.seconds)/Math.max(short.seconds,long.seconds)<=.25?'high':'low';
  return {status:'ready',ticks,seconds:ticks*seconds,rate,tickSeconds:seconds,confidence};
}
function label(result){
  if(result.status==='max')return 'RCL max';
  if(result.status==='stalled')return 'ETA: progress stalled';
  if(result.status!=='ready')return 'ETA: calculating';
  const minutes=Math.ceil(result.seconds/60);
  return 'ETA ~'+Math.floor(minutes/60)+'h '+minutes%60+'m ('+result.confidence+')';
}
module.exports={estimate,label};
