import { PACKAGES } from './packages.js'

/*
 * Logika Python Snake-a, bez React-a i DOM-a.
 *
 * Tabla je mreža cols x rows (podrazumevano COLS x ROWS, uspravno na telefonu obrnuto). Zmija se pomera korak po korak, a između
 * koraka se pozicije interpoliraju (from -> to), pa crtanje izgleda glatko.
 * update() vraća niz događaja; komponenta ih pretvara u skor, zvuk i efekte.
 *
 * Događaji: { type: 'eat', item, points, combo }, { type: 'conflict', item, installed },
 *           { type: 'die', cause: 'wall' | 'tail' }
 */

export const COLS = 24
export const ROWS = 14

export const PACKAGE_POINTS = 100
export const CONFLICT_PENALTY = 50
const START_LENGTH = 4
const PACKAGES_ON_BOARD = 3
const CONFLICT_SHRINK = 2
const MIN_LENGTH = 3
const CONFLICT_LIFETIME = [7, 10] // sekunde pre nego što se konflikt preseli
const SAFE_DISTANCE = 3 // novi predmet se ne pojavljuje ovoliko polja ispred glave
// Skretanje pritisnuto u prvih 35% koraka važi za taj korak (glava je tek krenula).
const LATE_TURN = 0.35
// Pred zidom ili repom zmija sačeka ovoliko sekundi pre sudara: vreme za poslednje skretanje.
const GRACE = 0.12

export const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
}

// Korak se ubrzava i sa vremenom i sa dužinom zmije.
const stepTime = (elapsed, length) => Math.max(0.075, 0.15 - 0.0011 * elapsed - 0.0015 * length)
// Broj konflikata na tabli raste tokom partije (1 -> 3).
const conflictTarget = (elapsed) => Math.min(3, 1 + Math.floor(elapsed / 20))

/** Množilac za combo: x1, pa +0.5 na svakih 5 paketa zaredom bez konflikta, najviše x3. */
export const comboMultiplier = (combo) => Math.min(3, 1 + Math.floor(combo / 5) * 0.5)

const random = (min, max) => min + Math.random() * (max - min)
const pick = (items) => items[Math.floor(Math.random() * items.length)]
const same = (a, b) => a.x === b.x && a.y === b.y

export function createEngine({ cols = COLS, rows = ROWS } = {}) {
  const startY = Math.floor(rows / 2)
  let body = Array.from({ length: START_LENGTH }, (_, i) => ({ x: 5 - i, y: startY }))
  let from = body.map((cell) => ({ ...cell }))
  let dir = DIRS.right
  let queue = [] // najviše dva unapred zadata skretanja
  let grow = 0
  let acc = 0
  let elapsed = 0
  let nextId = 0
  let items = []
  let dead = null
  let stalled = false // zmija stoji pred preprekom (GRACE)
  let prev = null // stanje pre poslednjeg koraka, za zakasnelo skretanje
  let pending = [] // događaji nastali van update-a (zakasnelo skretanje)

  let combo = 0
  let maxCombo = 0
  let eaten = 0
  let conflicts = 0
  let maxLength = START_LENGTH
  const installed = new Map() // id -> { name, version, count }
  const conflictLog = [] // npr. "numpy<2"

  function freeCell() {
    const head = body[0]
    for (let attempt = 0; attempt < 200; attempt++) {
      const cell = { x: Math.floor(Math.random() * cols), y: Math.floor(Math.random() * rows) }
      if (body.some((part) => same(part, cell))) continue
      if (items.some((item) => same(item, cell))) continue
      // Ne ispred same glave: igrač mora da ima vremena da reaguje.
      const ahead = (cell.x - head.x) * dir.x + (cell.y - head.y) * dir.y
      const side = Math.abs((cell.x - head.x) * dir.y) + Math.abs((cell.y - head.y) * dir.x)
      if (ahead >= 0 && ahead <= SAFE_DISTANCE && side <= 1) continue
      return cell
    }
    return null
  }

  function spawnPackage() {
    const onBoard = new Set(items.map((item) => item.pkg.id))
    const options = PACKAGES.filter((pkg) => !onBoard.has(pkg.id))
    const cell = freeCell()
    if (!cell) return
    items.push({ id: nextId++, kind: 'package', pkg: pick(options), ...cell, born: elapsed })
  }

  function spawnConflict() {
    const onBoard = new Set(items.filter((item) => item.kind === 'conflict').map((item) => item.pkg.id))
    const options = PACKAGES.filter((pkg) => installed.has(pkg.id) && !onBoard.has(pkg.id))
    if (options.length === 0) return
    const cell = freeCell()
    if (!cell) return
    items.push({
      id: nextId++,
      kind: 'conflict',
      pkg: pick(options),
      ...cell,
      born: elapsed,
      expires: elapsed + random(...CONFLICT_LIFETIME),
    })
  }

  function refill() {
    items = items.filter((item) => item.kind !== 'conflict' || item.expires > elapsed)
    while (items.filter((item) => item.kind === 'package').length < PACKAGES_ON_BOARD) {
      const before = items.length
      spawnPackage()
      if (items.length === before) break
    }
    const target = installed.size > 0 ? conflictTarget(elapsed) : 0
    while (items.filter((item) => item.kind === 'conflict').length < target) {
      const before = items.length
      spawnConflict()
      if (items.length === before) break
    }
  }

  /** Šta je na polju `head` za zmiju koja je trenutno `body`: null, 'wall' ili 'tail'. */
  function collision(head) {
    if (head.x < 0 || head.y < 0 || head.x >= cols || head.y >= rows) return 'wall'
    // Rep se pomera u istom koraku, pa ulazak na njegovo mesto nije sudar (osim kad zmija raste).
    const blocking = grow > 0 ? body : body.slice(0, -1)
    return blocking.some((part) => same(part, head)) ? 'tail' : null
  }

  function step(events) {
    const before = { body, from, dir, grow }
    const next = queue.shift()
    if (next) dir = next
    const head = { x: body[0].x + dir.x, y: body[0].y + dir.y }

    const hit = collision(head)
    if (hit) {
      prev = null
      if (stalled) return die(hit, events)
      stalled = true // prvi put samo stane; sudar je tek ako igrač ne skrene
      return
    }
    stalled = false
    const count = events.length
    move(head, events)
    // Zakasnelo skretanje sme da ponovi samo "prazan" korak (bez jela i konflikta).
    prev = events.length === count ? before : null
  }

  function move(head, events) {
    const old = body
    body = [head, ...old]
    if (grow > 0) grow--
    else body.pop()
    // Svaki deo klizi sa svog starog mesta na mesto dela ispred sebe; novi rep stoji.
    from = body.map((_, i) => ({ ...old[Math.min(i, old.length - 1)] }))

    const item = items.find((candidate) => same(candidate, head))
    if (!item) return
    items = items.filter((candidate) => candidate !== item)

    if (item.kind === 'package') {
      grow++
      combo++
      eaten++
      maxCombo = Math.max(maxCombo, combo)
      maxLength = Math.max(maxLength, body.length + grow)
      const entry = installed.get(item.pkg.id) ?? { name: item.pkg.id, version: item.pkg.version, count: 0 }
      entry.count++
      installed.set(item.pkg.id, entry)
      const points = Math.round(PACKAGE_POINTS * comboMultiplier(combo - 1))
      events.push({ type: 'eat', item, points, combo })
    } else {
      combo = 0
      conflicts++
      conflictLog.push(`${item.pkg.id}${item.pkg.conflict}`)
      const keep = Math.max(MIN_LENGTH, body.length - CONFLICT_SHRINK)
      body = body.slice(0, keep)
      from = from.slice(0, keep)
      grow = 0
      events.push({ type: 'conflict', item, installed: installed.get(item.pkg.id) })
    }
  }

  function die(cause, events) {
    dead = cause
    from = body.map((cell) => ({ ...cell }))
    events.push({ type: 'die', cause })
  }

  refill()
  // Početni paketi su već "iskočili", da bi se videli i tokom odbrojavanja.
  for (const item of items) item.born = -1

  return {
    /** Skretanje; okret za 180° i ponovljen pravac se ignorišu. */
    turn(name) {
      const next = DIRS[name]
      if (!next || dead) return
      const reverse = (a, b) => a.x === -b.x && a.y === -b.y
      const duration = stepTime(elapsed, body.length)

      // Zakasnelo skretanje: glava je tek krenula pravo, pa se ovaj korak ponavlja u novom
      // pravcu. Važi samo ako je prethodni korak bio prav, da ne pregazi skretanje pre njega.
      if (prev && !stalled && queue.length === 0 && prev.dir === dir && acc / duration < LATE_TURN) {
        if (next !== dir && !reverse(next, dir)) {
          const current = { body, from, grow }
          ;({ body, from, grow } = prev)
          const head = { x: body[0].x + next.x, y: body[0].y + next.y }
          if (!collision(head)) {
            dir = next
            prev = null
            move(head, pending)
            return
          }
          ;({ body, from, grow } = current)
        }
      }

      const last = queue.at(-1) ?? dir
      if (queue.length >= 2) return
      if (next === last || reverse(next, last)) return
      queue.push(next)
      // Zmija čeka pred preprekom: skretanje odmah pokreće sledeći korak.
      if (stalled) acc = Math.max(acc, duration)
    },

    update(dt) {
      const events = pending
      pending = []
      if (dead) return events
      elapsed += dt
      acc += dt
      const duration = stepTime(elapsed, body.length)
      while (acc >= duration && !dead) {
        acc -= duration
        step(events)
        if (stalled && !dead) acc = duration - GRACE
      }
      refill()
      return events
    },

    /** Stanje za crtanje; renderer samo čita. `t` je napredak trenutnog koraka (0..1). */
    view() {
      return {
        body,
        from,
        dir,
        items,
        elapsed,
        dead,
        t: dead || stalled ? 1 : Math.max(0, Math.min(1, acc / stepTime(elapsed, body.length))),
      }
    },

    summary() {
      const requirements = [...installed.values()].sort((a, b) => b.count - a.count)
      return {
        packages: eaten,
        conflicts,
        conflictLog: [...conflictLog],
        maxCombo,
        maxLength,
        length: body.length + grow,
        death: dead,
        requirements: requirements.map((entry) => ({ ...entry })),
        learned: requirements.map((entry) => `${entry.name}==${entry.version}`),
      }
    },
  }
}
