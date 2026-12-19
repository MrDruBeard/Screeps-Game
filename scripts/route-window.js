'use strict';

// Offline P04 replay. Join backups on the game clock before tracking workers.
// A stop is confirmed only by a cargo change on the next consecutive frame.
const fs = require('node:fs');

const validCoord = n => Number.isInteger(n) && n >= 0 && n < 50;
const tile = (x, y) => validCoord(x) && validCoord(y) ? x + ',' + y : null;
const distance = (x, y, p) => Math.max(Math.abs(x - p.x), Math.abs(y - p.y));

function collect(summaries, name) {
  const frames = new Map(), maps = new Map(), conflicts = new Set();
  let shard, repeats = 0, terrain, sources;
  for (const summary of summaries) {
    const layout = summary.rooms?.find(room => room.room === name)?.layout;
    if (!summary.shard || (shard && shard !== summary.shard) || !Array.isArray(layout?.creepFrames)) {
      throw new Error('Expected the same shard and a recorded room in every summary');
    }
    shard = summary.shard;
    if (layout.terrainMap?.length === 2500) terrain = layout.terrainMap;
    if (Array.isArray(layout.sources)) sources = layout.sources;
    if (Number.isSafeInteger(layout.tick) && Array.isArray(layout.structures)) {
      maps.set(layout.tick, new Set(layout.structures.filter(s => s.type === 'road').map(s => tile(s.x, s.y))));
    }
    for (const frame of layout.creepFrames) {
      if (!Number.isSafeInteger(frame.tick) || !Array.isArray(frame.creeps)) continue;
      const workers = frame.creeps.filter(c => c.role === 'hauler' && c.key)
        .map(c => [c.key, c.x, c.y, c.cargoEnergy, c.cargoCapacity, c.action, c.detail,
          c.targetX, c.targetY, c.targetType, !!c.fatigued, !!c.spawning])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
      if (workers.some((w, i) => i > 0 && workers[i - 1][0] === w[0])) conflicts.add(frame.tick);
      if (frames.has(frame.tick)) {
        repeats++;
        if (JSON.stringify(frames.get(frame.tick)) !== JSON.stringify(workers)) conflicts.add(frame.tick);
      } else frames.set(frame.tick, workers);
    }
  }
  for (const tick of conflicts) frames.delete(tick);
  if (!frames.size) throw new Error('No usable hauler observation frames');
  const mapTicks = [...maps.keys()].sort((a,b) => a - b);
  return { frames, shard, repeats, conflicts: conflicts.size, terrain, sources, maps, mapTicks };
}

function stop(c) {
  const location = tile(c.targetX, c.targetY);
  return location ? (c.type || 'unknown') + '@' + location : 'unknown';
}

function startTrip(c, tick, sources) {
  const nearby = tile(c.targetX, c.targetY) && sources?.filter(s => distance(c.targetX, c.targetY, s) <= 1);
  const source = nearby?.length === 1 ? tile(nearby[0].x, nearby[0].y) : null;
  return { tick, source, pickup: stop(c), capacity: c.capacity, delivered: 0, stops: new Set(),
    waiting: 0, fatigue: 0, stationary: 0, loadedMoves: 0, emptyMoves: 0,
    road: 0, plain: 0, swamp: 0, unknown: 0 };
}

function travel(trip, prev, next, roads, terrain) {
  if (prev.detail === 'no-delivery' && prev.energy > 0) trip.waiting++;
  if (prev.action !== 'travel') return;
  if (prev.fatigued) { trip.fatigue++; return; }
  if (prev.x === next.x && prev.y === next.y) { trip.stationary++; return; }
  if (prev.energy > 0) trip.loadedMoves++;
  else trip.emptyMoves++;
  const code = terrain?.[50 * next.y + next.x];
  if (!roads) trip.unknown++;
  else if (roads.has(tile(next.x, next.y))) trip.road++;
  else if (code === '2') trip.swamp++;
  else if (code === '0') trip.plain++;
  else trip.unknown++;
}

function profile(trips) {
  const values = trips.map(t => t.elapsed).sort((a,b) => a-b);
  const n = values.length;
  const first = trips[0];
  const total = field => trips.reduce((sum, t) => sum + t[field], 0);
  const totals = {};
  for (const field of ['elapsed', 'delivered', 'waiting', 'fatigue', 'stationary',
    'loadedMoves', 'emptyMoves', 'road', 'plain', 'swamp', 'unknown']) totals[field] = total(field);
  return { pickup: first.pickup, adjacentSource: first.source, destination: first.destination,
    nextPickup: first.nextPickup, capacity: first.capacity, count: n,
    medianTicks: (values[Math.floor((n-1)/2)] + values[Math.floor(n/2)]) / 2,
    p90Ticks: values[Math.ceil(n * 0.9) - 1], totals };
}

// Group by exact destination within one tick. An en-route worker has no
// accepted transfer. Only a consecutive observation can confirm cargo loss.
function recordTargets(workers, totals) {
  const stops = new Map();
  for (const c of workers.values()) {
    if (c.energy <= 0 || !c.type || !tile(c.targetX, c.targetY)) continue;
    const moving = c.action === 'travel' && c.detail === 'transfer';
    if (!moving && c.action !== 'transfer') continue;
    const key = stop(c);
    if (!stops.has(key)) stops.set(key, { type:c.type, transfers:[], travel:0 });
    const group = stops.get(key);
    if (moving) group.travel++;
    else group.transfers.push(c);
  }
  for (const {type, transfers, travel} of stops.values()) {
    const mode = transfers.length > 1 ? 'multiple-transfers' :
      transfers.length === 1 ? (travel ? 'transfer-and-travel' : 'solo') : 'travel-only';
    const key = JSON.stringify([type, mode]);
    if (!totals.has(key)) totals.set(key, { type, mode, targetTicks:0, travelTicks:0,
      attempts:0, unknown:0, unchanged:0, decreased:0, energyDecrease:0 });
    const row = totals.get(key);
    row.targetTicks++;
    row.travelTicks += travel;
    row.attempts += transfers.length;
    row.unknown += transfers.length;
    for (const c of transfers) c.outcome = row;
  }
}

function routeWindow(summaries, name) {
  const data = collect(summaries, name);
  const ticks = [...data.frames.keys()].sort((a,b) => a-b);
  const groups = new Map(), destinations = new Map();
  let previous = new Map(), interrupted = 0, completed = 0, mapIndex = -1;
  for (const tick of ticks) {
    while (data.mapTicks[mapIndex + 1] <= tick) mapIndex++;
    const mapTick = data.mapTicks[mapIndex];
    // No look-ahead. An older snapshot is a proxy for the road surface at arrival.
    const roads = tick - mapTick < 100 ? data.maps.get(mapTick) : null;
    const current = new Map();
    for (const [key,x,y,energy,capacity,action,detail,targetX,targetY,type,fatigued,spawning] of data.frames.get(tick)) {
      if (spawning || !tile(x,y) || !Number.isFinite(energy) || !Number.isFinite(capacity) ||
          capacity <= 0 || energy < 0 || energy > capacity) continue;
      const c = { tick,x,y,energy,capacity,action,detail,targetX,targetY,type,fatigued };
      current.set(key, c);
      const p = previous.get(key);
      if (!p || p.tick !== tick-1 || p.capacity !== capacity || distance(x,y,p) > 1) continue;
      previous.delete(key);
      const delta = energy - p.energy;
      if (p.outcome && delta <= 0) {
        p.outcome.unknown--;
        if (!delta) p.outcome.unchanged++;
        else {
          p.outcome.decreased++;
          p.outcome.energyDecrease -= delta;
        }
      }
      const pickup = delta > 0 && ['pickup','withdraw'].includes(p.action);
      const delivery = delta < 0 && p.action === 'transfer';
      let trip = p.trip;
      if (pickup && p.energy === 0) {
        if (trip?.delivered > 0) {
          trip.elapsed = p.tick - trip.tick;
          trip.nextPickup = stop(p);
          trip.destination = trip.stops.size === 1 ? [...trip.stops][0] : 'multiple';
          const group = JSON.stringify([trip.pickup, trip.source, trip.destination, trip.nextPickup, capacity]);
          if (!groups.has(group)) groups.set(group, []);
          groups.get(group).push(trip);
          completed++;
        } else if (trip) interrupted++;
        trip = startTrip(p, p.tick, data.sources);
      } else if (trip && delta !== 0 && !delivery) {
        // Mixed pickups, drops and unaccounted cargo changes break source attribution.
        interrupted++;
        trip = null;
      }
      if (!trip) continue;
      if (delivery) {
        trip.delivered -= delta;
        trip.stops.add(stop(p));
      }
      travel(trip, p, c, roads, data.terrain);
      c.trip = trip;
    }
    for (const c of previous.values()) if (c.trip) interrupted++;
    recordTargets(current, destinations);
    previous = current;
  }
  for (const c of previous.values()) if (c.trip) interrupted++;
  return { shard: data.shard, room: name, frames: ticks.length, repeatedFrames: data.repeats,
    conflictingFrames: data.conflicts, completed, interrupted,
    deliveryTargets: [...destinations.values()],
    routes: [...groups.values()].map(profile) };
}

if (require.main === module) {
  const [room, ...files] = process.argv.slice(2);
  if (!room || !files.length) throw new Error('Usage: node scripts/route-window.js ROOM summary.json [...]');
  function* read() {
    for (const file of files) yield JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  console.log(JSON.stringify(routeWindow(read(), room), null, 2));
}

module.exports = { routeWindow };
