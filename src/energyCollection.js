// Shared collection scoring; reservations expire every tick.
const activity = require('activity');
let tick, claims = new Map(), cache = new Map();
function reset(now) {
  if (tick !== now) { tick = now; claims.clear(); cache.clear(); }
}
function choose(candidates, free, reserved, distance) {
  let best = null, score = 0;
  for (const candidate of candidates) {
    const amount = Math.min(free, Math.max(0, candidate.amount - (reserved.get(candidate.target.id) || 0)));
    if (!amount) continue;
    const range = distance(candidate.target);
    if (!Number.isFinite(range) || range < 0) continue;
    const value = amount / (1 + Math.max(0, range - 1));
    if (value > score) { score = value; best = { ...candidate, amount, score }; }
  }
  return best;
}
function collect(creep, allowedStores) {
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
  const selected = choose(cache.get(room.name).filter(c => c.action === 'pickup' || !allowedStores || allowedStores.has(c.target.id)), free, claims, t => creep.pos.getRangeTo(t));
  if (!selected) return false;
  const {target, action, amount} = selected;
  const result = action === 'pickup' ? creep.pickup(target) : creep.withdraw(target, RESOURCE_ENERGY, amount);
  if (result === OK || result === ERR_NOT_IN_RANGE) {
    claims.set(target.id, (claims.get(target.id)||0)+amount);
    if (result === OK) activity.record(creep, action, target, 'target_to_creep', 'energy/travel');
    else { activity.travel(creep,target,action+': energy/travel'); creep.moveTo(target,{range:1}); }
    return true;
  }
  activity.recordResult(creep,action,target,result,'target_to_creep');
  return false;
}
module.exports={choose,collect};
