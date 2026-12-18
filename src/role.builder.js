const utils = require('utils');
const activity = require('activity');

module.exports = {
  run(creep) {
    if (utils.updateWorking(creep)) {
      // Source containers unlock stationary mining and efficient hauling; finish them first.
      const containerSites = creep.room.find(FIND_CONSTRUCTION_SITES, {
        filter: site => site.structureType === STRUCTURE_CONTAINER,
      });
      const site = containerSites.length
        ? creep.pos.findClosestByPath(containerSites)
        : creep.pos.findClosestByPath(FIND_CONSTRUCTION_SITES);
      if (site) {
        const result = creep.build(site);
        activity.recordResult(creep, 'build', site, result, 'creep_to_target');
        if (result === ERR_NOT_IN_RANGE) { activity.travel(creep, site, 'build'); creep.moveTo(site); }
      } else {
        utils.upgrade(creep); // nothing to build, so help upgrade
      }
    } else {
      utils.getEnergy(creep);
    }
  },
};
