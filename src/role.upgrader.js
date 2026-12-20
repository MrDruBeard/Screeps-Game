const utils = require('utils');
const collection = require('energyCollection');

module.exports = {
  run(creep) {
    if (utils.updateWorking(creep)) utils.upgrade(creep);
    else if (!collection.collect(creep)) utils.getEnergy(creep);
  },
};
