const utils = require('utils');
const activity = require('activity');

function prioritySites(sites) {
  const containers = sites.filter(site => site.structureType === STRUCTURE_CONTAINER);
  if (containers.length) return containers;
  const capacity = sites.filter(site => site.structureType === 'spawn' ||
    site.structureType === 'extension' || site.structureType === 'storage');
  if (capacity.length) return capacity;
  const roads = sites.filter(site => site.structureType === 'road');
  return roads.length ? roads : sites;
}

module.exports = {
  prioritySites,
  run(creep) {
    if (utils.updateWorking(creep)) {
      // Source containers unlock stationary mining and efficient hauling; finish them first.
      const sites = creep.room.find(FIND_CONSTRUCTION_SITES);
      const preferred = prioritySites(sites);
      const site = creep.pos.findClosestByPath(preferred) ||
        creep.pos.findClosestByPath(sites);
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
