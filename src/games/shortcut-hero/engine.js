import { matches } from './keys.js'

/*
 * Logika Shortcut Hero-a, bez React-a i DOM-a.
 *
 * Sve je u vremenu, ne u pikselima: svaka pločica ima trenutak `hitTime` kada
 * stiže do linije pogotka, a crtanje samo pretvara "koliko još sekundi" u
 * dubinu na stazi. Pločice dolaze jedna po jedna, pa je u zoni uvek najviše
 * jedna. update() i press() vraćaju niz događaja; komponenta ih pretvara u
 * skor, zvuk i efekte.
 */

export const GRADES = [
  { id: 'perfect', label: 'Perfect', window: 0.14, points: 150 },
  { id: 'great', label: 'Great', window: 0.28, points: 100 },
  { id: 'good', label: 'Good', window: Infinity, points: 60 },
]
// Prozor pogotka je nesimetričan: malo ranije se prašta više nego kasnije.
export const HIT_EARLY = 0.55
export const HIT_LATE = 0.4
const EARLY_WINDOW = 1.4 // tačna prečica ovoliko pre zone: "prerano", bez kazne
export const WRONG_PENALTY = 10
const FIRST_HIT = 3.2 // sekunde do prve pločice (vidi se već tokom odbrojavanja)
const HARD_AFTER = 18 // posle ovoliko sekundi stižu i prečice sa 3+ tastera
const RESOLVED_LINGER = 0.7

/** Koliko sekundi pločica putuje od horizonta do linije: sporo na početku, brže kasnije. */
export const lookahead = (t) => Math.max(3.3, 5.6 - 0.04 * t)
const spawnInterval = (t) => Math.max(1.75, 3.1 - 0.024 * t)

export const COMBO_STEP = 8
/** Množilac za combo: x1, pa +0.5 na svakih COMBO_STEP uzastopnih pogodaka, najviše x3. */
export const comboMultiplier = (combo) => Math.min(3, 1 + Math.floor(combo / COMBO_STEP) * 0.5)

function shuffle(items) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function createEngine(initialShortcuts) {
  let shortcuts = initialShortcuts
  let elapsed = 0
  let nextHit = FIRST_HIT
  let nextId = 0
  let tiles = []
  let bag = []
  let bagHard = false
  let lastShortcutId = null
  let combo = 0
  let maxCombo = 0
  const stats = { perfect: 0, great: 0, good: 0, missed: 0, early: 0, wrong: 0 }
  const learned = new Map() // id -> { action, keys, hits }

  const timeToZone = (tile) => tile.hitTime - elapsed

  // "Vreća" prečica: svaka se pojavi jednom pre nego što krene ponavljanje.
  // Na početku samo kratke prečice (do dva tastera), kasnije sve.
  function drawShortcut() {
    const hard = elapsed >= HARD_AFTER
    if (bag.length === 0 || hard !== bagHard) {
      bagHard = hard
      const pool = hard ? shortcuts : shortcuts.filter((s) => s.keys.length <= 2)
      bag = shuffle(pool.length > 0 ? pool : shortcuts)
      if (bag.length > 1 && bag.at(-1).id === lastShortcutId) bag.unshift(bag.pop())
    }
    const shortcut = bag.pop()
    lastShortcutId = shortcut.id
    return shortcut
  }

  function spawn(hitTime) {
    tiles.push({
      id: nextId++,
      shortcut: drawShortcut(),
      hitTime,
      state: 'pending',
      grade: null,
      resolvedAt: 0,
      shakeAt: -1,
    })
  }

  /** Najbliža pločica koja još može da se pogodi. */
  function target() {
    return tiles.find((tile) => tile.state === 'pending' && timeToZone(tile) >= -HIT_LATE) ?? null
  }

  function fill() {
    while (nextHit - elapsed <= lookahead(elapsed)) {
      spawn(nextHit)
      nextHit += spawnInterval(nextHit)
    }
  }

  return {
    /** Promena keymap-a usred partije: pločice zadržavaju akciju, menjaju se tasteri. */
    setShortcuts(next) {
      shortcuts = next
      const byId = new Map(next.map((shortcut) => [shortcut.id, shortcut]))
      for (const tile of tiles) tile.shortcut = byId.get(tile.shortcut.id) ?? tile.shortcut
      bag = []
    },

    update(dt) {
      const events = []
      elapsed += dt
      fill()

      for (const tile of tiles) {
        if (tile.state === 'pending' && timeToZone(tile) < -HIT_LATE) {
          tile.state = 'missed'
          tile.resolvedAt = elapsed
          stats.missed++
          combo = 0
          events.push({ type: 'miss', tile })
        }
      }

      tiles = tiles.filter((tile) => tile.state === 'pending' || elapsed - tile.resolvedAt < RESOLVED_LINGER)
      return events
    },

    /**
     * late: koliko je sekundi prošlo od poslednjeg update-a do pritiska (vreme događaja),
     * da ocena ne zavisi od toga kada je browser nacrtao frejm.
     */
    press(input, late = 0) {
      const tile = target()
      if (!tile) return []
      const t = timeToZone(tile) - late
      if (t > EARLY_WINDOW) return [] // ništa nije blizu zone: pritisak se ignoriše

      if (!matches(tile.shortcut.spec, input)) {
        tile.shakeAt = elapsed
        stats.wrong++
        combo = 0
        return [{ type: 'wrong', tile }]
      }

      if (t > HIT_EARLY) {
        stats.early++
        return [{ type: 'early', tile }]
      }

      const grade = GRADES.find((g) => Math.abs(t) <= g.window)
      tile.state = 'hit'
      tile.grade = grade.id
      tile.resolvedAt = elapsed
      stats[grade.id]++
      combo++
      maxCombo = Math.max(maxCombo, combo)

      const entry = learned.get(tile.shortcut.id) ?? { action: tile.shortcut.action, hits: 0 }
      entry.keys = tile.shortcut.keys
      entry.hits++
      learned.set(tile.shortcut.id, entry)

      const points = Math.round(grade.points * comboMultiplier(combo - 1))
      return [{ type: 'hit', tile, grade, points, combo }]
    },

    /** Kopija stanja za crtanje (renderer ne sme da dira mutabilne objekte engine-a). */
    view() {
      fill()
      const active = target()
      return {
        elapsed,
        lookahead: lookahead(elapsed),
        combo,
        multiplier: comboMultiplier(combo),
        tiles: tiles.map((tile) => {
          const t = timeToZone(tile)
          return {
            id: tile.id,
            t,
            state: tile.state,
            grade: tile.grade,
            age: tile.state === 'pending' ? 0 : elapsed - tile.resolvedAt,
            shake: tile.shakeAt < 0 ? Infinity : elapsed - tile.shakeAt,
            action: tile.shortcut.action,
            keys: tile.shortcut.keys,
            inZone: tile === active && t <= HIT_EARLY && t >= -HIT_LATE,
          }
        }),
      }
    },

    summary() {
      const hits = stats.perfect + stats.great + stats.good
      const attempts = hits + stats.missed
      return {
        ...stats,
        hits,
        maxCombo,
        accuracy: attempts === 0 ? 0 : Math.round((hits / attempts) * 100),
        learned: [...learned.values()].sort((a, b) => b.hits - a.hits),
      }
    },
  }
}
