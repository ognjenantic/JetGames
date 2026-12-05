import { csName, METHOD_NAMES } from './methods.js'
import { ROOT, chainOf, parentOf } from './registry.js'

/*
 * Pravi C# prikaz klase vozila za code panel. Sve se čita iz prave hijerarhije:
 * lanac klasa iz registra, pomaci konstruktora i metoda iz config.vehicles, a
 * override-i refleksijom: da li prototip klase ima SVOJ getter/metodu i koliko puta
 * telo metode zove `super.<ista metoda>()`. Zato prikaz ne može da se raziđe sa
 * onim što igra stvarno radi (konvencija: prvo base pozivi, pa sopstveni pomak).
 *
 * Linija je { text, gutter, member }: gutter je ikonica na margini kao u Rider-u
 * ('inherits' klasa ima roditelja, 'override' član override-uje base, 'overridden'
 * virtual član override-uje neka klasa u lancu), a member je C# ime metode kojoj
 * linija pripada (za isticanje izvršenih metoda).
 */

/** Svojstva koja klase smeju da override-uju: JS getter, C# ime, ključ množioca u config-u. */
export const OVERRIDABLE = [
  { js: 'launchPower', cs: 'LaunchPower', key: 'launch' },
  { js: 'durability', cs: 'Durability', key: 'durability' },
]

export const STAT_NAMES = {
  speed: 'Speed',
  handling: 'Handling',
  armor: 'Armor',
  mass: 'Mass',
  fuel: 'Fuel',
  lift: 'Lift',
}
const I = '    '

/** Broj kao C# float literal: 1.25f, 12f. */
export const csFloat = (value) => `${Number(value.toFixed(2))}f`

/** Da li klasa sama (ne neki predak) override-uje člana. */
export const overrides = (type, prop) => type !== ROOT && Object.hasOwn(type.prototype, prop)

/** Koliko puta override metode zove `super.<method>()` (čita se iz izvornog koda funkcije). */
export function baseCalls(type, method) {
  const source = Object.getOwnPropertyDescriptor(type.prototype, method)?.value?.toString() ?? ''
  return source.split(`super.${method}(`).length - 1
}

/** Telo koje dodaje pomak statistika: "Speed += 2f;" po statistici. */
const deltaLines = (delta = {}, indent, member) =>
  Object.entries(delta).map(([key, value]) => ({
    text: `${indent}${STAT_NAMES[key]} ${value < 0 ? '-=' : '+='} ${csFloat(Math.abs(value))};`,
    member,
  }))

function rootSource(config, chain) {
  const { launchK, launchMass, launchLift, durabilityMass } = config.formulas
  const own = config.vehicles.Vehicle
  const overridden = (prop) => chain.some((type) => overrides(type, prop))
  const lines = [
    { text: 'public class Vehicle' },
    { text: '{' },
    ...Object.entries(STAT_NAMES).map(([key, name]) => ({ text: `${I}public float ${name} = ${csFloat(own.stats[key] ?? 0)};` })),
    { text: '' },
    { text: `${I}public virtual float LaunchPower`, gutter: overridden('launchPower') ? 'overridden' : null, member: 'LaunchPower' },
    { text: `${I}${I}=> Speed * ${csFloat(launchK)} / (Mass + ${csFloat(launchMass)})`, member: 'LaunchPower' },
    { text: `${I}${I} + Lift * ${csFloat(launchLift)};`, member: 'LaunchPower' },
    { text: `${I}public virtual float Durability`, gutter: overridden('durability') ? 'overridden' : null, member: 'Durability' },
    { text: `${I}${I}=> Armor + Mass * ${csFloat(durabilityMass)};`, member: 'Durability' },
  ]
  for (const method of METHOD_NAMES) {
    const member = csName(method)
    lines.push(
      { text: '' },
      { text: `${I}public virtual void ${member}()`, gutter: overridden(method) ? 'overridden' : null, member },
      { text: `${I}{`, member },
      ...deltaLines(own.methods[method], `${I}${I}`, member),
      { text: `${I}}`, member },
    )
  }
  lines.push({ text: '}' })
  return lines
}

function derivedSource(type, config, { sealedByGate }) {
  const own = config.vehicles[type.id]
  const sealed = type.sealed || sealedByGate
  const lines = [
    { text: `public ${sealed ? 'sealed ' : ''}class ${type.id} : ${parentOf(type).id}`, gutter: 'inherits' },
    { text: '{' },
  ]
  if (sealedByGate) {
    const bonus = Object.entries(config.sealedBonus)
      .map(([key, value]) => `${STAT_NAMES[key]} +${value}`)
      .join(', ')
    lines.push({ text: `${I}// sealed: JIT devirtualizuje pozive` }, { text: `${I}// ${bonus}` })
  }
  lines.push(
    { text: `${I}public ${type.id}() : base()` },
    { text: `${I}{` },
    ...deltaLines(own.stats, `${I}${I}`),
    { text: `${I}}` },
  )
  for (const { js, cs, key } of OVERRIDABLE) {
    if (!overrides(type, js)) continue
    lines.push(
      { text: '' },
      { text: `${I}public override float ${cs}`, gutter: 'override', member: cs },
      { text: `${I}${I}=> base.${cs} * ${csFloat(own[key] ?? 1)};`, member: cs },
    )
  }
  for (const method of METHOD_NAMES) {
    if (!overrides(type, method)) continue
    const member = csName(method)
    const calls = Array.from({ length: baseCalls(type, method) }, () => ({ text: `${I}${I}base.${member}();`, member }))
    lines.push(
      { text: '' },
      { text: `${I}public override void ${member}()`, gutter: 'override', member },
      { text: `${I}{`, member },
      ...calls,
      ...deltaLines(own.methods?.[method], `${I}${I}`, member),
      { text: `${I}}`, member },
    )
  }
  lines.push({ text: '}' })
  return lines
}

/** C# izvor jedne klase iz lanca trenutnog vozila. */
export function classSource(type, vehicle) {
  const chain = chainOf(vehicle.type)
  if (type === ROOT) return rootSource(vehicle.config, chain)
  return derivedSource(type, vehicle.config, { sealedByGate: vehicle.sealedByGate && type === vehicle.type })
}

const round = (value) => Math.round(value * 10) / 10

/** Statistike koje panel prikazuje (osnovne + izvedena svojstva). */
export function statsOf(vehicle) {
  return {
    speed: round(vehicle.speed),
    handling: round(vehicle.handling),
    armor: round(vehicle.armor),
    mass: round(vehicle.mass),
    fuel: round(vehicle.fuel),
    lift: round(vehicle.lift),
    launchPower: round(vehicle.launchPower),
    durability: round(vehicle.durability),
  }
}

/**
 * Sve što code panel prikazuje za trenutno vozilo. `call` (opciono) je poslednji poziv
 * metode: { code, frames }, frames su okviri iz Vehicle.frame() (C# imena).
 */
export function describeVehicle(vehicle, call = null) {
  const chain = chainOf(vehicle.type)
  return {
    id: vehicle.type.id,
    sealed: vehicle.isSealed,
    files: chain.map((type) => ({ id: type.id, lines: classSource(type, vehicle) })),
    stats: statsOf(vehicle),
    call: call && {
      code: call.code,
      frames: call.frames.map((frame) => ({ type: frame.type, method: csName(frame.method), depth: frame.depth })),
    },
  }
}

/** Isto što i describeVehicle, plus pomaci statistika u odnosu na prethodni opis (za code panel). */
export function describeChange(previous, vehicle, call = null) {
  const next = describeVehicle(vehicle, call)
  const deltas = {}
  if (previous) {
    for (const [key, value] of Object.entries(next.stats)) deltas[key] = round(value - previous.stats[key])
  }
  return { ...next, deltas }
}
