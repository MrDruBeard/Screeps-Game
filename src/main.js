module.exports.loop = function () {
  for (const name in Memory.creeps) {
    if (!Game.creeps[name]) delete Memory.creeps[name];
  }
  if (Game.time % 10 === 0) {
    console.log('Deployed code is running. Tick:', Game.time);
  }
};
