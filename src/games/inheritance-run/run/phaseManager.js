import { chainOf } from '../vehicles/registry.js'
import { createLaunchPhase } from './launchPhase.js'
import { createObstaclePhase } from './obstaclePhase.js'

/*
 * PhaseManager: prelaz iz faze kapija u završnu fazu.
 *
 * Preporuka (kapija `Auto()` i zvezdica na kapiji) poredi virtual svojstva vozila:
 * LaunchPower (lako i brzo, leti) prema Durability (teško i oklopljeno, trpi udarce),
 * sa težinama iz config.final.recommend. Pošto su to override-ovana svojstva, istu
 * statistiku različite klase "vide" različito (Bmx leti dalje, Tanker izdrži više).
 */
export function recommendPhase(vehicle, config) {
  const { launch, durability } = config.final.recommend
  return vehicle.launchPower * launch >= vehicle.durability * durability ? 'launch' : 'obstacles'
}

/** Pravi završnu fazu ('launch' ili 'obstacles') od trenutnog stanja vožnje. */
export function createFinalPhase(kind, state, config) {
  return kind === 'launch' ? createLaunchPhase(state, config) : createObstaclePhase(state, config)
}

/**
 * Okviri čitanja virtual svojstva (npr. 'launchPower'), kao kod poziva metode: od
 * najizvedenije klase koja ga override-uje, kroz base, do Vehicle-a (konvencija:
 * override svojstva zove base jednom).
 */
export function propertyFrames(vehicle, prop) {
  const owners = chainOf(vehicle.type)
    .reverse()
    .filter((type, i, all) => Object.hasOwn(type.prototype, prop) || i === all.length - 1)
  return owners.map((type, depth) => ({ type: type.id, method: prop, depth }))
}
