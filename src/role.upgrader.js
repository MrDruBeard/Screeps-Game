const utils = require('utils');

module.exports = {
  run(creep) {
    if (utils.updateWorking(creep)) utils.upgrade(creep);
    else utils.getEnergy(creep);
  },
};
