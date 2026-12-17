const MAX_EVENTS = 40;

function record(room, type, summary) {
  if (!room || !room.memory) return;
  const memory = room.memory.diagnostics || (room.memory.diagnostics = { version: 1, events: [] });
  memory.events = Array.isArray(memory.events) ? memory.events : [];
  memory.events.push({ tick: Game.time, type, summary: String(summary || type).slice(0, 180) });
  if (memory.events.length > MAX_EVENTS) memory.events.splice(0, memory.events.length - MAX_EVENTS);
  memory.version = 1;
}

module.exports = { record, constants: { MAX_EVENTS } };
