'use strict';

const fs = require('node:fs');
const count = n => Number.isSafeInteger(n) && n >= 0;

// Offline sensitivity check. Shift one purchase at a time, holding travel
// and the preceding purchase's observed refill schedule fixed.
function minerWindow(summaries, name, earlier = 0) {
  if (!count(earlier)) throw new Error('Expected nonnegative integer ticks');
  const arrivals = new Map(), purchases = new Map();
  let shard, repeats = 0, skipped = 0;
  for (const summary of summaries) {
    const room = summary.rooms?.find(r => r.room === name);
    if (!summary.shard || (shard && shard !== summary.shard) || !room)
      throw new Error('Expected the same shard and room');
    shard = summary.shard;
    for (const p of room.spawnRefills ?? []) {
      if (!count(p?.tick)) continue;
      const prev = purchases.get(p.tick);
      const full = count(p.fullTicks) ? p.fullTicks : null;
      if (!prev) purchases.set(p.tick, { role:p.role, cost:p.cost, full });
      else if (prev.role !== p.role || prev.cost !== p.cost ||
               (prev.full != null && full != null && prev.full !== full)) prev.conflict = true;
      else prev.full ??= full;
    }
    if (room.minerArrivals?.version !== 1) { skipped++; continue; }
    for (const o of room.minerArrivals.observations ?? []) {
      if (typeof o?.source !== 'string' || !o.source || !count(o.purchaseTick) ||
          !count(o.firstHarvestTick) || !count(o.purchaseToHarvest) ||
          o.firstHarvestTick - o.purchaseTick !== o.purchaseToHarvest ||
          !count(o.fatigue) || o.fatigue > o.purchaseToHarvest ||
          (o.noHarvestTicks != null && !count(o.noHarvestTicks))) { skipped++; continue; }
      const key = JSON.stringify([o.source, o.purchaseTick]);
      const old = arrivals.get(key);
      if (!old) arrivals.set(key, { source:o.source, tick:o.purchaseTick,
        lead:o.purchaseToHarvest, fatigue:o.fatigue, gap:o.noHarvestTicks ?? null });
      else {
        repeats++;
        if (old.lead !== o.purchaseToHarvest || old.fatigue !== o.fatigue ||
            (old.gap != null && o.noHarvestTicks != null && old.gap !== o.noHarvestTicks))
          old.conflict = true;
        else old.gap ??= o.noHarvestTicks;
      }
    }
  }
  const ticks = [...purchases.keys()].sort((a,b) => a-b);
  const sources = new Map();
  const events = [...arrivals.values()].sort((a,b) => a.tick-b.tick);
  const ambiguous = new Set(events.filter((e,i) => e.tick === events[i-1]?.tick).map(e => e.tick));
  for (const e of events) {
    const p = purchases.get(e.tick);
    if (ambiguous.has(e.tick) || e.conflict || p?.conflict || p?.role !== 'miner') {
      skipped++;
      continue;
    }
    const prior = ticks.findLast(t => t < e.tick);
    const prev = purchases.get(prior);
    const shifted = e.tick - earlier;
    // Positive deficit means the previous observed pool was still refilling.
    // It does not establish that the miner was unaffordable.
    const refill = prior == null || prev.conflict || prev.full == null ? null : prior + prev.full;
    const row = { ...e, fullTicks:p.full,
      remainingGap:e.gap == null ? null : Math.max(0, e.gap - earlier),
      excessAdvance:e.gap == null ? null : Math.max(0, earlier - e.gap),
      crossesPurchase:prior == null ? null : shifted <= prior,
      beforeFullBy:refill == null || shifted <= prior ? null : Math.max(0, refill - shifted) };
    if (!sources.has(e.source)) sources.set(e.source, []);
    sources.get(e.source).push(row);
  }
  return { shard, room:name, earlier, repeats, skipped, sources:[...sources].map(([source, rows]) => {
    const measured = rows.filter(r => r.gap != null);
    const sum = key => measured.length ? measured.reduce((n,r) => n+r[key], 0) : null;
    return { source, measured:measured.length, gap:sum('gap'), remainingGap:sum('remainingGap'),
      excessAdvance:sum('excessAdvance'), rows };
  }) };
}

if (require.main === module) {
  const [room, advance, ...files] = process.argv.slice(2);
  if (!room || !files.length) throw new Error('Usage: node scripts/miner-window.js ROOM EARLIER_TICKS summary.json [...]');
  function* read() {
    for (const file of files) yield JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  console.log(JSON.stringify(minerWindow(read(), room, Number(advance)), null, 2));
}

module.exports = { minerWindow };
