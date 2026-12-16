const utils = require('utils');

module.exports = {
  run(creep) {
    if (utils.updateWorking(creep)) {
      const site = creep.pos.findClosestByPath(FIND_CONSTRUCTION_SITES);
      if (site) {
        if (creep.build(site) === ERR_NOT_IN_RANGE) creep.moveTo(site);
      } else {
        utils.upgrade(creep); // nothing to build, so help upgrade
      }
    } else {
      utils.getEnergy(creep);
    }
  },
};
