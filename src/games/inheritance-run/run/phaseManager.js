import { chainOf } from '../vehicles/registry.js'

/**
 * Okviri čitanja virtual svojstva (npr. 'durability'), kao kod poziva metode: od
 * najizvedenije klase koja ga override-uje, kroz base, do Vehicle-a (konvencija:
 * override svojstva zove base jednom). Code panel ih prikazuje na početku staze.
 */
export function propertyFrames(vehicle, prop) {
  const owners = chainOf(vehicle.type)
    .reverse()
    .filter((type, i, all) => Object.hasOwn(type.prototype, prop) || i === all.length - 1)
  return owners.map((type, depth) => ({ type: type.id, method: prop, depth }))
}
