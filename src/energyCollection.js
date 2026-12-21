// Shared collection scoring; travel reservations expire without progress.

let tick, claims = new Map(), cache = new Map(), journeys = new Map();
function reset(now) {
  if (tick !== now) {
    tick = now; claims.clear(); cache.clear();
    for (const [name, j] of journeys) {
      const c = Game.creeps[name];
      if (!c || c.memory.working || c.room.name !== j.room || now > j.expires ||
          !Game.getObjectById(j.id) || !c.store.getFreeCapacity(RESOURCE_ENERGY)) {
        journeys.delete(name); continue;
      }
      claims.set(j.id, (claims.get(j.id)||0)+j.amount);
    }
  }
}
function choose(candidates, free, reserved, distance, preferDrops = false) {
  let best = null, score = 0;
  for (const candidate of candidates) {
    const amount = Math.min(free, Math.max(0, candidate.amount - (reserved.get(candidate.target.id) || 0)));
    if (!amount) continue;
    // Pickup cannot specify an amount; do not consume another creep's reservation.
    if (candidate.action === 'pickup' && amount < Math.min(free, candidate.amount)) continue;
    const range = distance(candidate.target);
    if (!Number.isFinite(range) || range < 0) continue;
    const value = amount / (1 + Math.max(0, range - 1)) * (preferDrops && candidate.action === 'pickup' ? 2 : 1);
    if (value > score) { score = value; best = { ...candidate, amount, score }; }
  }
  return best;
}
function collect(creep, allowedStores) {
  const activity = require('activity');
  reset(Game.time);
  const room = creep.room, free = creep.store.getFreeCapacity(RESOURCE_ENERGY);
  if (!free) return false;
  if (!cache.has(room.name)) {
    const drops = room.find(FIND_DROPPED_RESOURCES).filter(t => t.resourceType === RESOURCE_ENERGY)
      .map(target => ({target, amount:target.amount, action:'pickup'}));
    const stores = room.find(FIND_STRUCTURES).filter(t =>
      (t.structureType === STRUCTURE_CONTAINER || (t.my && t.structureType === STRUCTURE_STORAGE)) &&
      t.store && t.store[RESOURCE_ENERGY]>0)
      .map(target => ({target, amount:target.store[RESOURCE_ENERGY], action:'withdraw'}));
    cache.set(room.name, drops.concat(stores));
  }
  const previous = journeys.get(creep.name);
  if (previous) {
    claims.set(previous.id, Math.max(0,(claims.get(previous.id)||0)-previous.amount));
    journeys.delete(creep.name);
  }
  const selected = choose(cache.get(room.name).filter(c => c.action === 'pickup' || !allowedStores || allowedStores.has(c.target.id)), free, claims, t => creep.pos.getRangeTo(t), room.name==='W19N23' && room.controller?.level===3 && ['worker','upgrader','builder'].includes(creep.memory.role));
  if (!selected) return false;
  const {target, action, amount} = selected;
  const result = action === 'pickup' ? creep.pickup(target) : creep.withdraw(target, RESOURCE_ENERGY, amount);
  if (result === OK || result === ERR_NOT_IN_RANGE) {
    claims.set(target.id, (claims.get(target.id)||0)+amount);
    if (result === ERR_NOT_IN_RANGE) {
      const range = creep.pos.getRangeTo(target);
      const progress = !previous || previous.id !== target.id || range < previous.range;
      if (progress || Game.time < previous.expires) {
        journeys.set(creep.name,{id:target.id,room:room.name,amount,range:progress?range:previous.range,expires:progress?Game.time+5:previous.expires});
      }
    }
    if (result === OK) activity.record(creep, action, target, 'target_to_creep', 'energy/travel');
    else { activity.travel(creep,target,action+': energy/travel'); creep.moveTo(target,{range:1}); }
    return true;
  }
  activity.recordResult(creep,action,target,result,'target_to_creep');
  return false;
}
module.exports={choose,collect};
