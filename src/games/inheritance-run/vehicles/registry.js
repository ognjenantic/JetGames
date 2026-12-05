import { Bike, Bmx, Chopper, Motorcycle, SuperBike } from './types/bikes.js'
import { Car, DragRacer, DuneBuggy, OffRoadCar, RaceCar, RallyCar, SportsCar, Van } from './types/cars.js'
import { MonsterTruck, Tanker, Truck } from './types/trucks.js'
import { METHOD_NAMES } from './methods.js'
import { Vehicle } from './Vehicle.js'

/*
 * Registar i fabrika vozila. Roditelj i deca klase se ne upisuju ručno: čitaju se iz
 * pravog lanca prototipova (Object.getPrototypeOf(SportsCar) === Car), pa je stablo
 * u igri uvek isto kao stablo u kodu.
 *
 * Nova klasa vozila = klasa u types/ + jedan red ovde + unos u config.vehicles.
 */
export const VEHICLE_TYPES = [
  Vehicle,
  Bike,
  Motorcycle,
  SuperBike,
  Chopper,
  Bmx,
  Car,
  SportsCar,
  RaceCar,
  DragRacer,
  Van,
  OffRoadCar,
  RallyCar,
  DuneBuggy,
  Truck,
  MonsterTruck,
  Tanker,
]

const byId = new Map(VEHICLE_TYPES.map((type) => [type.id, type]))

export const ROOT = Vehicle

export const getType = (id) => byId.get(id) ?? null

/** Direktan roditelj klase (null za Vehicle). */
export const parentOf = (type) => (type === ROOT ? null : Object.getPrototypeOf(type))

/** Registrovane klase koje direktno nasleđuju `type`. */
export const childrenOf = (type) => VEHICLE_TYPES.filter((child) => child !== ROOT && parentOf(child) === type)

/** Lanac od korena do klase: [Vehicle, Car, SportsCar]. */
export function chainOf(type) {
  const chain = []
  for (let current = type; current; current = parentOf(current)) chain.unshift(current)
  return chain
}

/** Nivo klase u hijerarhiji (Vehicle = 0). */
export const tierOf = (type) => chainOf(type).length - 1

/**
 * Fabrika: pravi instancu tražene klase (kroz ceo lanac konstruktora) i ponavlja
 * ranije pozive metoda (`history`), pa override-i nove klase važe i za stare izbore.
 */
export function createVehicle(type, config, history = []) {
  return new type(config).replay(history, getType)
}

/**
 * Provera registra (samo u razvoju): jedinstveni id-jevi, roditelj je registrovan,
 * niko ne nasleđuje sealed klasu i svaka klasa (i svaki njen override metode) ima
 * svoje vrednosti u config-u.
 */
export function validateRegistry(config) {
  const problems = []
  if (byId.size !== VEHICLE_TYPES.length) problems.push('dva vozila imaju isti static id')
  for (const type of VEHICLE_TYPES) {
    if (!Object.hasOwn(type, 'id')) problems.push(`${type.name}: nema svoj static id`)
    if (!config.vehicles[type.id]) problems.push(`${type.id}: nema unos u config.vehicles`)
    for (const method of METHOD_NAMES) {
      if (Object.hasOwn(type.prototype, method) && !config.vehicles[type.id]?.methods?.[method]) {
        problems.push(`${type.id}.${method}: override nema unos u config.vehicles.${type.id}.methods`)
      }
    }
    const parent = parentOf(type)
    if (type === ROOT) continue
    if (!VEHICLE_TYPES.includes(parent)) problems.push(`${type.id}: roditelj nije registrovan`)
    else if (parent.sealed) problems.push(`${type.id}: nasleđuje sealed klasu ${parent.id}`)
  }
  if (problems.length) throw new Error(`Registar vozila:\n${problems.join('\n')}`)
}
