import { matches } from './keys.js'

/*
 * Logika Shortcut Hero-a, bez React-a i DOM-a.
 *
 * Pločice padaju odozgo nadole kroz jednu kolonu ka liniji pogotka pri dnu.
 * Prozori pogotka su u sekundama (a ne u pikselima), pa je težina ista bez
 * obzira na visinu ekrana. Pločice dolaze jedna po jedna, pa je u zoni uvek
 * najviše jedna. update() i press() vraćaju niz događaja; komponenta
 * ih pretvara u skor i zvuk.
 */

export const TILE_HEIGHT = 112 // px, okvirna visina pločice (za ulazak i izlazak sa ekrana)
export const ZONE_POSITION = 0.88 // udeo visine trake, meren odozgo

export const GRADES = [
  { id: 'perfect', label: 'Perfect', window: 0.1, points: 150 },
  { id: 'great', label: 'Great', window: 0.2, points: 100 },
  { id: 'good', label: 'Good', window: 0.35, points: 60 },
]
export const HIT_WINDOW = GRADES.at(-1).window
const EARLY_WINDOW = 0.9 // pritisak tačne prečice ovoliko pre zone računa se kao "prerano"
export const WRONG_PENALTY = 25
const FIRST_TILE_DELAY = 2.5 // sekunde dok prva pločica ne stigne do zone
const RESOLVED_LINGER = 0.6 // koliko pogođena pločica ostaje na ekranu (animacija)

// Brzina je udeo visine trake u sekundi; raste postepeno tokom partije
// (put od vrha do linije: ~5 s na početku, ~2.4 s na kraju).
const speedFactor = (t) => 0.18 + 0.0033 * t
const spawnInterval = (t) => Math.max(1.3, 2.7 - 0.024 * t)

/** Množilac za combo: x1, pa +0.5 na svakih 10 uzastopnih pogodaka, najviše x3. */
export const comboMultiplier = (combo) => Math.min(3, 1 + Math.floor(combo / 10) * 0.5)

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
  let height = 0
  let spawnTimer = 0
  let nextId = 0
  let tiles = []
  let bag = []
  let lastShortcutId = null
  let combo = 0
  let maxCombo = 0
  const stats = { perfect: 0, great: 0, good: 0, missed: 0, early: 0, wrong: 0 }
  const learned = new Map() // id -> { action, keys, hits }

  const speed = () => speedFactor(elapsed) * height
  const zoneY = () => height * ZONE_POSITION
  /** Pozitivno: pločica tek dolazi; negativno: prošla je centar zone. */
  const timeToZone = (tile) => (zoneY() - tile.y) / speed()

  // "Vreća" prečica: svaka se pojavi jednom pre nego što krene ponavljanje.
  function drawShortcut() {
    if (bag.length === 0) {
      bag = shuffle(shortcuts)
      if (bag.length > 1 && bag.at(-1).id === lastShortcutId) bag.unshift(bag.pop())
    }
    const shortcut = bag.pop()
    lastShortcutId = shortcut.id
    return shortcut
  }

  function spawn(y) {
    tiles.push({
      id: nextId++,
      shortcut: drawShortcut(),
      y,
      state: 'pending',
      grade: null,
      resolvedAt: 0,
      shakes: 0,
    })
  }

  /** Najbliža pločica koja još može da se pogodi. */
  function target() {
    return tiles.find((tile) => tile.state === 'pending' && timeToZone(tile) >= -HIT_WINDOW) ?? null
  }

  return {
    /** Promena keymap-a usred partije: pločice zadržavaju akciju, menjaju se tasteri. */
    setShortcuts(next) {
      shortcuts = next
      const byId = new Map(next.map((shortcut) => [shortcut.id, shortcut]))
      for (const tile of tiles) tile.shortcut = byId.get(tile.shortcut.id) ?? tile.shortcut
      bag = []
    },

    update(dt, trackHeight) {
      height = trackHeight
      if (height <= 0) return []
      const events = []
      elapsed += dt

      if (nextId === 0) {
        spawn(zoneY() - speed() * FIRST_TILE_DELAY)
        spawnTimer = spawnInterval(elapsed)
      }
      spawnTimer -= dt
      if (spawnTimer <= 0) {
        spawn(-TILE_HEIGHT / 2)
        spawnTimer += spawnInterval(elapsed)
      }

      const dy = speed() * dt
      for (const tile of tiles) {
        tile.y += dy
        if (tile.state === 'pending' && timeToZone(tile) < -HIT_WINDOW) {
          tile.state = 'missed'
          tile.resolvedAt = elapsed
          stats.missed++
          combo = 0
          events.push({ type: 'miss', tile })
        }
      }

      tiles = tiles.filter(
        (tile) =>
          tile.y < height + TILE_HEIGHT &&
          !(tile.state === 'hit' && elapsed - tile.resolvedAt > RESOLVED_LINGER),
      )
      return events
    },

    press(input) {
      const tile = target()
      if (!tile) return []
      const t = timeToZone(tile)
      if (t > EARLY_WINDOW) return [] // ništa nije blizu zone: pritisak se ignoriše

      if (!matches(tile.shortcut.spec, input)) {
        tile.shakes++
        stats.wrong++
        combo = 0
        return [{ type: 'wrong', tile }]
      }

      if (t > HIT_WINDOW) {
        stats.early++
        combo = 0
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

    /** Kopija stanja za crtanje (React ne sme da dira mutabilne objekte engine-a). */
    snapshot() {
      if (height <= 0) return { zoneY: 0, zoneHeight: 0, tiles: [] }
      const active = target()
      return {
        zoneY: zoneY(),
        zoneHeight: speed() * HIT_WINDOW * 2,
        tiles: tiles.map((tile) => ({
          id: tile.id,
          y: tile.y,
          state: tile.state,
          grade: tile.grade,
          shakes: tile.shakes,
          action: tile.shortcut.action,
          keys: tile.shortcut.keys,
          inZone: tile === active && Math.abs(timeToZone(tile)) <= HIT_WINDOW,
        })),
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
