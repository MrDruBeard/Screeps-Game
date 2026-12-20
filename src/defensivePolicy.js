// HP objectives are bounded by structure capacity at the point of use.
const levels = {
  3:[10000,100000,150000],4:[25000,100000,250000],
  5:[50000,250000,500000],6:[100000,500000,1000000],
  7:[250000,1000000,3000000],8:[500000,3000000,10000000]
};
function objectives(level, state, threat=false) {
  const [minimum,normal,surplus]=levels[level] || [3000,10000,10000];
  const rich=state==='surplus';
  return {minimum,normal,surplus,target:rich&&!threat?surplus:normal,
    discretionary:rich&&!threat};
}
module.exports={objectives};
