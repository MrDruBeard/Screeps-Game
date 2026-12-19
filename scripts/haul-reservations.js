'use strict';

// P07 shadow calculation. A claim lasts one observation only. Every new frame
// starts from measured stock, so dead workers and vanished targets release it.
const DELIVERY = ['spawn', 'extension', 'tower', 'controllerContainer', 'storage'];
const finite = n => Number.isSafeInteger(n) && n >= 0;
const coordinate = n => finite(n) && n < 50;

function resources(sample) {
  const logistics = sample.logistics;
  const delivery = logistics?.deliveryCapacity;
  if (!delivery || !DELIVERY.every(k => finite(delivery.free?.[k]) &&
      finite(delivery.capacity?.[k]) && delivery.free[k] <= delivery.capacity[k]) ||
      !Array.isArray(logistics.droppedPiles) || !finite(sample.sourceContainerEnergy)) return null;

  const drop = new Map();
  for (const pile of logistics.droppedPiles.slice(0, 12)) {
    if (!pile || !coordinate(pile.x) || !coordinate(pile.y) || !finite(pile.amount)) return null;
    // Match the live hauler's minimum pile size.
    if (pile.amount >= 100) drop.set('drop@' + pile.x + ',' + pile.y, pile.amount);
  }
  drop.set('sourceContainers', sample.sourceContainerEnergy);
  return {
    pickup: drop,
    delivery: new Map(DELIVERY.map(k => [k, delivery.free[k]])),
  };
}

function request(c) {
  if (!c.key || c.role !== 'hauler' || c.spawning || !finite(c.cargoCapacity) ||
      !finite(c.cargoEnergy) || c.cargoEnergy > c.cargoCapacity) return null;
  const intent = c.action === 'travel' || c.action === 'idle' ? c.detail : c.action;
  if (intent === 'transfer' || intent === 'no-delivery') {
    const target = c.targetType === 'container' ? 'controllerContainer' : c.targetType;
    return { key: c.key, amount: c.cargoEnergy, side: 'delivery',
      target: intent === 'transfer' && DELIVERY.includes(target) ? target : null };
  }
  if (!['pickup', 'withdraw', 'no-pickup'].includes(intent)) return null;
  let target = null;
  if (intent === 'withdraw') target = 'sourceContainers';
  if (intent === 'pickup' && coordinate(c.targetX) && coordinate(c.targetY)) {
    target = 'drop@' + c.targetX + ',' + c.targetY;
  }
  return { key: c.key, amount: c.cargoCapacity - c.cargoEnergy, side: 'pickup', target };
}

function allocate(stock, requests, allowAlternatives) {
  const left = new Map(stock);
  const assignments = [];
  const unassigned = new Set(requests);
  // Priority buckets follow room needs. At each bucket retain workers already
  // targeting it before proposing other workers. Never split one worker.
  for (const [target, capacity] of stock) {
    const preferred = requests.filter(r => r.target === target);
    const fallback = allowAlternatives ? requests.filter(r => r.target !== target) : [];
    let remaining = capacity;
    for (const r of preferred.concat(fallback)) {
      if (!remaining) break;
      if (!unassigned.has(r)) continue;
      const amount = Math.min(remaining, r.amount);
      remaining -= amount;
      unassigned.delete(r);
      assignments.push({ from: r.target, to: target, amount });
    }
    left.set(target, remaining);
  }
  const unserved = [...left.values()].reduce((sum, n) => sum + n, 0);
  const reserved = assignments.reduce((sum, r) => sum + r.amount, 0);
  return { unserved, reserved, assignments, left };
}

function compare(stock, requests) {
  const current = allocate(stock, requests, false);
  const alternate = allocate(stock, requests, true);
  let conflicts = 0, excess = 0;
  for (const [target, amount] of stock) {
    const claims = requests.filter(r => r.target === target);
    const total = claims.reduce((n, r) => n + r.amount, 0);
    if (claims.length > 1 && total > amount) {
      conflicts++;
      excess += total - amount;
    }
  }
  return {
    requests: requests.length, noTarget: requests.filter(r => !r.target).length,
    missingTarget: requests.filter(r => r.target && !stock.has(r.target)).length,
    conflicts, excess, currentReserved: current.reserved, shadowReserved: alternate.reserved,
    change: alternate.reserved - current.reserved,
    unclaimed: alternate.unserved,
    spawnUnserved: alternate.left.get('spawn') ?? null,
    alternatives: alternate.assignments.filter(r => r.from !== r.to).slice(0, 8),
  };
}

function simulate(sample, frame) {
  if (!finite(sample?.tick) || frame?.tick !== sample.tick || !Array.isArray(frame.creeps)) return null;
  const stock = resources(sample);
  if (!stock) return null;
  const requests = frame.creeps.slice(0, 100).filter(Boolean).map(request).filter(r => r && r.amount > 0);
  if (new Set(requests.map(r => r.key)).size !== requests.length) return null;
  return {
    tick: sample.tick, expiresAt: sample.tick + 1,
    incompletePiles: sample.logistics.droppedPilesOmitted > 0 || sample.logistics.droppedPiles.length > 12,
    pickup: compare(stock.pickup, requests.filter(r => r.side === 'pickup')),
    delivery: compare(stock.delivery, requests.filter(r => r.side === 'delivery')),
  };
}

function reservationReview(room) {
  if (!Array.isArray(room.layout?.creepFrames) || !Array.isArray(room.economyHistory)) return null;
  const frames = new Map(room.layout.creepFrames.slice(-301).map(f => [f.tick, f]));
  const samples = new Map(room.economyHistory.slice(-4).map(s => [s.tick, s]));
  const observations = [...samples.values()].map(s => simulate(s, frames.get(s.tick))).filter(Boolean);
  return observations.length ? { version: 1, mode: 'shadow', scope: 'category', observations } : null;
}

module.exports = { simulate, reservationReview };
