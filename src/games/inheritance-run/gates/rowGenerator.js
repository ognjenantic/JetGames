import { METHODS, csName } from '../vehicles/methods.js'
import { childrenOf, createVehicle } from '../vehicles/registry.js'

/*
 * Generator redova kapija. Red je { id, z, kind, gates, bornAt }, a kapija
 * { id, lane, kind, code, title, hint, ... }:
 *   code    tekst na kapiji (C#), npr. ": SportsCar", "SpeedUp()"
 *   hint    kratak pregled šta se menja ("Speed +4 · Armor −1"), izračunat na kopiji vozila
 *   kind    'inheritance' (target = id klase) ili 'method' (method = JS ime, virtual poziv)
 *
 * Red nasleđivanja nudi samo klase koje stvarno nasleđuju trenutnu klasu (iz registra).
 * Ako ih je manje od tri, slobodne trake su nasumične metode (ostaješ u istoj klasi i
 * pozoveš metodu). Zapečaćena klasa ili list stabla nemaju red nasleđivanja (gatePhase
 * tada završava kapije). Redosled kapija po trakama je uvek nasumičan, da bi igrač morao da čita.
 */

const STAT_LABEL = { speed: 'Speed', armor: 'Armor', mass: 'Mass', fuel: 'Fuel' }

function shuffle(list) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/** Dve najveće promene statistika (relativno prema config.maxStats), npr. "Speed +4 · Armor −1". */
function hintFor(before, after, config) {
  return Object.keys(STAT_LABEL)
    .map((key) => ({ key, delta: Math.round((after.stat(key) - before.stat(key)) * 10) / 10 }))
    .filter(({ delta }) => delta !== 0)
    .sort((a, b) => Math.abs(b.delta) / config.maxStats[b.key] - Math.abs(a.delta) / config.maxStats[a.key])
    .slice(0, 2)
    .map(({ key, delta }) => `${STAT_LABEL[key]} ${delta > 0 ? '+' : '−'}${Math.abs(delta)}`)
    .join(' · ') || 'bez promene'
}

function makeRow({ options, index, z, kind, bornAt, config }) {
  return {
    id: index,
    z,
    kind,
    bornAt,
    gates: shuffle(options)
      .slice(0, config.lanes.length)
      .map((option, i) => ({ ...option, id: `${index}:${option.code}`, lane: config.lanes[i] })),
  }
}

/**
 * Sledeći red nasleđivanja za trenutno vozilo, ili null ako nema dalje
 * (klasa je sealed ili list stabla).
 */
export function createInheritanceRow({ vehicle, z, index, config, bornAt = 0 }) {
  if (vehicle.isSealed) return null
  const children = childrenOf(vehicle.type)
  if (children.length === 0) return null

  const options = children.map((type) => ({
    kind: 'inheritance',
    target: type.id,
    title: type.id,
    code: `: ${type.id}`,
    hint: hintFor(vehicle, createVehicle(type, config, vehicle.history), config),
  }))
  const picked = shuffle(options).slice(0, config.lanes.length)
  for (const { js } of shuffle(METHODS).slice(0, config.lanes.length - picked.length)) {
    picked.push(methodGate(vehicle, js, config))
  }
  return makeRow({ options: picked, index, z, kind: 'inheritance', bornAt, config })
}

/** Kapija metode (virtual poziv): tekst i pregled efekta na kopiji vozila. */
function methodGate(vehicle, method, config) {
  const preview = vehicle.clone()
  preview.call(method)
  const name = csName(method)
  return { kind: 'method', method, title: name, code: `${name}()`, hint: hintFor(vehicle, preview, config) }
}
