import { METHODS, METHOD_NAMES, csName } from '../vehicles/methods.js'
import { ROOT, childrenOf, createVehicle } from '../vehicles/registry.js'

/*
 * Generator redova kapija. Red je { id, z, kind, gates, bornAt }, a kapija
 * { id, lane, kind, code, title, hint, ... }:
 *   code    tekst na kapiji (C#), npr. ": SportsCar", "Turbo()", "base.Jump()"
 *   hint    kratak pregled šta se menja ("Speed +4 · Armor −1"), izračunat na kopiji vozila
 *   kind    'inheritance' (target = id klase) ili 'method'
 *           (method = JS ime, mode = 'virtual' | 'override' | 'base')
 *
 * Red nasleđivanja nudi samo klase koje stvarno nasleđuju trenutnu klasu (iz registra).
 * Ako ih je manje od tri, slobodne trake su nasumične metode (ostaješ u istoj klasi i
 * pozoveš metodu). Zapečaćena klasa ili list stabla nemaju red nasleđivanja (gatePhase
 * tada pravi red metoda).
 *
 * Red metoda nudi tri metode. Ako trenutna klasa sama override-uje neku metodu, red
 * (sa verovatnoćom config.track.overridePairChance) nudi par `override X()` (izvršava
 * override) i `base.X()` (izvršava roditeljevu verziju), plus jednu drugu metodu.
 * Redosled kapija po trakama je uvek nasumičan, da bi igrač morao da čita.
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
    picked.push(methodGate(vehicle, js, 'virtual', config))
  }
  return makeRow({ options: picked, index, z, kind: 'inheritance', bornAt, config })
}

/** Kapija metode: tekst prema načinu poziva i pregled efekta na kopiji vozila. */
function methodGate(vehicle, method, mode, config) {
  const preview = vehicle.clone()
  if (mode === 'base') preview.callBase(method)
  else preview.call(method)
  const name = csName(method)
  const code = mode === 'base' ? `base.${name}()` : mode === 'override' ? `override ${name}()` : `${name}()`
  return { kind: 'method', method, mode, title: name, code, hint: hintFor(vehicle, preview, config) }
}

/** Red od tri metode (sa parom override / base kad klasa sama override-uje neku metodu). */
export function createMethodRow({ vehicle, z, index, config, bornAt = 0 }) {
  const own = vehicle.type === ROOT ? [] : METHOD_NAMES.filter((m) => Object.hasOwn(vehicle.type.prototype, m))
  const options = []
  if (own.length > 0 && Math.random() < config.track.overridePairChance) {
    const method = own[Math.floor(Math.random() * own.length)]
    options.push(methodGate(vehicle, method, 'override', config), methodGate(vehicle, method, 'base', config))
  }
  const used = new Set(options.map((o) => o.method))
  for (const { js } of shuffle(METHODS)) {
    if (options.length >= config.lanes.length) break
    if (used.has(js)) continue
    options.push(methodGate(vehicle, js, 'virtual', config))
    used.add(js)
  }
  return makeRow({ options, index, z, kind: 'method', bornAt, config })
}

/**
 * Račvanje ka završnoj fazi: levo `Launch()`, u sredini `Auto()` (faza koju statistike
 * preporučuju), desno `Obstacles()`. Strane su uvek iste, da se ne čita u žurbi;
 * preporučena faza je označena zvezdicom.
 */
export function createForkRow({ vehicle, z, index, bornAt = 0, recommended, config }) {
  const star = (phase) => (phase === recommended ? '★ ' : '')
  const launchPower = Math.round(vehicle.launchPower * 10) / 10
  const durability = Math.round(vehicle.durability * 10) / 10
  const options = [
    { phase: 'launch', code: 'Launch()', hint: `${star('launch')}LaunchPower ${launchPower}` },
    { phase: 'auto', code: 'Auto()', hint: `→ ${recommended === 'launch' ? 'Launch()' : 'Obstacles()'}` },
    { phase: 'obstacles', code: 'Obstacles()', hint: `${star('obstacles')}Durability ${durability}` },
  ]
  return {
    id: index,
    z,
    kind: 'fork',
    bornAt,
    recommended,
    gates: options.map((option, i) => ({
      ...option,
      kind: 'phase',
      title: option.code,
      id: `${index}:${option.code}`,
      lane: config.lanes[i],
    })),
  }
}
