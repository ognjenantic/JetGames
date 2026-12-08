import { PRODUCTS } from '../../data/products.js'

/*
 * Logika slot aparata sa tri bubnja (bez Reacta).
 *
 * Pozicija bubnja je u "poljima": polje k trake stoji na liniji dobitka kada je offset === k,
 * a veći indeks je iznad linije, pa traka "pada" nadole (kao u SlotReel-u).
 * Svaki bubanj ima svoju traku (dve promešane kopije proizvoda), kao na pravom aparatu.
 *
 * Šansa za tri ista počinje kao kod tri nezavisna izvlačenja (~1/36) i raste sa svakim
 * promašajem zaredom (`winChance`), pa linija najkasnije posle 16 promašaja sigurno pada.
 *
 * Svaki spin košta ulog (saldo, features/wallet), a tri ista donose ulog × PAYOUT[proizvod].
 * U proseku linija pada na ~7,8 spinova, a prosečan množilac je ~7,4, pa aparat pri stalnom
 * ulogu vraća ~95% uloženog. Promena uloga vraća brojač promašaja na nulu (TripleReel), da se
 * šansa ne bi "punila" malim ulogom pa naplatila velikim.
 */

export const REELS = 3

/** Množilac uloga za tri ista, po proizvodu (tabela isplata ide redom kao PRODUCTS). */
export const PAYOUT = {
  webstorm: 4,
  pycharm: 5,
  datagrip: 6,
  'intellij-idea': 7,
  clion: 8,
  rider: 10,
  air: 12,
}

export const payoutFor = (product, bet) => bet * (PAYOUT[product.id] ?? 0)

const mod = (value, n) => ((value % n) + n) % n
const rand = (min, max) => min + Math.random() * (max - min)
const pick = (list) => list[Math.floor(Math.random() * list.length)]

function shuffle(list) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/** Traka od 12 polja bez dva ista susedna (ni preko kraja), da near-miss uvek ima drugi simbol do sebe. */
function makeStrip() {
  for (;;) {
    const strip = [...shuffle(PRODUCTS), ...shuffle(PRODUCTS)]
    if (strip.every((product, i) => product !== strip[(i + 1) % strip.length])) return strip
  }
}

export const makeStrips = () => Array.from({ length: REELS }, makeStrip)

export const stripAt = (strip, index) => strip[mod(index, strip.length)]

const slotsOf = (strip, product) => strip.flatMap((p, i) => (p === product ? [i] : []))

/** Samo u dev modu: `?slot=win` uvek veže liniju, `?slot=near` uvek daje dva ista bez trećeg. */
function forcedOutcome() {
  if (!import.meta.env.DEV) return null
  const value = new URLSearchParams(window.location.search).get('slot')
  return value === 'win' || value === 'near' ? value : null
}

/** Šansa za liniju posle `misses` promašaja zaredom: 2,8% · 13% (5) · 43% (10) · 93% (15) · 100% (16). */
export const winChance = (misses) => Math.min(1, 1 / 36 + 0.004 * misses * misses)

/**
 * Ishod jednog okretanja. `options[reel]` su polja trake na kojima taj bubanj sme da stane
 * (kočenje bira najbliže), `symbols` proizvodi na liniji (treći je null kod near-miss-a),
 * `win` tri ista, `anticipation` prva dva ista.
 *
 * Dobitak se izvlači prvi, po `winChance`. Bez dobitka su prva dva simbola nasumična, a ako su
 * ista, treći bubanj staje tik do tog simbola (pola puta ga prebaci preko linije, pola puta
 * stane tik pre nje): to je near-miss.
 */
export function rollSpin(strips, previousId, misses = 0) {
  const forced = forcedOutcome()
  const fresh = PRODUCTS.filter((product) => product.id !== previousId) // isti IDE ne dva puta zaredom
  const win = forced ? forced === 'win' : Math.random() < winChance(misses)

  let a
  let b
  let c = null
  if (win) {
    a = b = c = pick(fresh)
  } else {
    a = forced ? pick(fresh) : pick(PRODUCTS)
    b = forced ? a : pick(PRODUCTS)
    if (a !== b) c = pick(PRODUCTS)
  }

  const near = (strip) =>
    slotsOf(strip, a).flatMap((slot) => [mod(slot + 1, strip.length), mod(slot - 1, strip.length)])

  return {
    options: [slotsOf(strips[0], a), slotsOf(strips[1], b), c ? slotsOf(strips[2], c) : near(strips[2])],
    symbols: [a, b, c],
    win,
    anticipation: a === b,
  }
}

/** Prvo polje >= `from` koje je jedno od dozvoljenih mesta trake. */
function nearestSlot(from, options, stripLength) {
  const start = Math.ceil(from)
  return Math.min(...options.map((slot) => start + mod(slot - start, stripLength)))
}

/* Tajming i oblik pokreta (ms, brzine u poljima po ms). */
export const MOTION = {
  maxSpeed: 1 / 52, // ~19 polja u sekundi
  accel: 260, // od nule do pune brzine
  kick: 140, // trzaj unazad pre zaleta, kao kad se povuče ručica
  kickDistance: 0.2,
  stopAt: [950, 1400, 1850], // kada koji bubanj počinje da koči
  decel: 480, // najkraće kočenje
  order: 320, // najmanji razmak između početaka kočenja dva susedna bubnja
  snap: 190, // turbo: trajanje "škljocanja" jednog bubnja
  snapGap: 110, // turbo: razmak između zaključavanja susednih bubnjeva
  anticipation: [1700, 2400], // koliko se treći bubanj vrti duže kada su prva dva ista
  anticipationDecel: 1400,
  slamAnticipation: 350, // turbo: napetost na trećem bubnju je kraća, ali postoji
  slamAnticipationDecel: 600,
  win: 2400, // proslava dobitka pre sledećeg spina
}

export const REDUCED_MOTION = {
  ...MOTION,
  kick: 0,
  kickDistance: 0,
  stopAt: [300, 450, 600],
  decel: 200,
  order: 120,
  snap: 120,
  snapGap: 80,
  anticipation: [600, 600],
  anticipationDecel: 500,
  slamAnticipation: 200,
  slamAnticipationDecel: 300,
  win: 1600,
}

export const randomStopAt = (motion) => motion.stopAt.map((at, i) => at + (i ? rand(-60, 80) : rand(-40, 40)))

export const anticipationTime = (motion, slammed) =>
  slammed ? motion.slamAnticipation : rand(...motion.anticipation)

/** Prebačaj (+) ili podbačaj (-) pri zaustavljanju, i vreme vraćanja na liniju. */
export const randomBounce = (reduced) =>
  reduced ? { overshoot: 0, settle: 0 } : { overshoot: rand(0.1, 0.24) * (Math.random() < 0.5 ? -1 : 1), settle: rand(240, 380) }

/**
 * Plan kočenja: bubanj nastavlja punom brzinom do tačke `from`, a odatle koči tačno
 * `duration` do polja trake `slot`. Ease-out cubic na početku ima nagib 3, pa je put kočenja
 * brzina·trajanje/3 i kočenje nastavlja trenutnom brzinom, bez trzaja. Zbog čekanja na pravo
 * polje bubanj se vrti malo duže, što deluje prirodno (svaki staje malo drugačije).
 */
export function planStop({ offset, speed, options, stripLength, minDuration, overshoot, settle, delay = 0 }) {
  const v = Math.max(speed, MOTION.maxSpeed * 0.8)
  const brake = (v * minDuration) / 3
  // `delay`: kočenje sme da počne tek posle ovoliko ms (bubnjevi staju strogo s leva na desno).
  const target = nearestSlot(offset + v * delay + brake - overshoot, options, stripLength)
  return { speed: v, from: target + overshoot - brake, to: target, overshoot, duration: minDuration, settle }
}

/**
 * Turbo (drugi pritisak tokom okretanja): bubanj odmah "škljocne" na najbliže dozvoljeno polje,
 * bez čekanja na tačku kočenja. Kratko i oštro, pa se bubnjevi zaključaju jedan za drugim.
 */
export function snapStop({ offset, options, stripLength, duration, overshoot, settle }) {
  const target = nearestSlot(offset + 1, options, stripLength)
  return { speed: 0, from: offset, to: target, overshoot, duration, settle }
}

export const easeOutCubic = (p) => 1 - (1 - p) ** 3
export const easeInOutCubic = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2)

/** Pozicija tokom kočenja; `phase` je 'main' do udarca, 'settle' dok se vraća, 'done' na kraju. */
export function stopPosition(stop, elapsed) {
  const { from, to, overshoot, duration, settle } = stop
  if (elapsed < duration) return { offset: from + (to + overshoot - from) * easeOutCubic(elapsed / duration), phase: 'main' }
  const t = elapsed - duration
  if (t < settle) return { offset: to + overshoot - overshoot * easeInOutCubic(t / settle), phase: 'settle' }
  return { offset: to, phase: 'done' }
}
