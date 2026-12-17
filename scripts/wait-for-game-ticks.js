const SHARD = process.env.SCREEPS_SHARD || 'shard1';
const START_TICK = Number(process.env.SCREEPS_START_TICK);
const TICKS_TO_WAIT = Number(process.env.SCREEPS_TICKS_TO_WAIT || 25);
const POLL_MS = 5000;
const TIMEOUT_MS = 30 * 60 * 1000;

if (!Number.isSafeInteger(START_TICK) || START_TICK < 0) {
  throw new Error('SCREEPS_START_TICK must be a valid game tick');
}
if (!Number.isSafeInteger(TICKS_TO_WAIT) || TICKS_TO_WAIT < 1) {
  throw new Error('SCREEPS_TICKS_TO_WAIT must be a positive integer');
}

async function currentTick() {
  const response = await fetch('https://screeps.com/api/game/time?shard=' + encodeURIComponent(SHARD), {
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Screeps game-time request failed: HTTP ' + response.status);
  const result = await response.json();
  if (!Number.isSafeInteger(result.time)) throw new Error('Screeps API returned an invalid game tick');
  return result.time;
}

async function main() {
  const target = START_TICK + TICKS_TO_WAIT;
  const deadline = Date.now() + TIMEOUT_MS;
  let lastTick = START_TICK;
  console.log('Waiting for shard', SHARD, 'to reach tick', target, '(deployment began at', START_TICK + ')');
  while (Date.now() < deadline) {
    lastTick = await currentTick();
    console.log('Current tick:', lastTick, '| target:', target);
    if (lastTick >= target) {
      console.log('Tick target reached; post-deployment backup can proceed.');
      return;
    }
    await new Promise(resolve => setTimeout(resolve, POLL_MS));
  }
  throw new Error('Timed out waiting for ' + TICKS_TO_WAIT + ' game ticks; last tick was ' + lastTick);
}

main().catch(error => {
  console.error('Tick wait failed:', error.message || error);
  process.exit(1);
});
