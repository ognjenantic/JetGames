import { currentLane, drive } from './drive.js'

/*
 * Staza sa preprekama (posle kapija). Zidovi od kocki (C# izuzeci) stoje preko staze,
 * ali zid najčešće ima rupu (1–2 kocke od 3 trake), pa se izbegava skretanjem. U rupi
 * ponekad stoji pickup: `GC.Collect()` vraća HP, `try { }` je štit koji uhvati sledeći
 * izuzetak. Zid pređen bez udarca je čist prolaz: gradi combo (množilac na svaka
 * config.final.course.streakStep), udarac odnosi HP po vrsti izuzetka, uspori vozilo i
 * prekida combo. Zidovi su sve gušći, a vožnja sve brža do cilja. HP je baseHp +
 * Durability (virtual svojstvo, neke klase ga override-uju), a dužina staze raste sa Fuel-om.
 *
 * Stavka staze je { id, wall, z, lane, kind: 'cube' | 'pickup', type | pickup, resolved }.
 *
 * Događaji:
 *   { type: 'dodge', streak, multiplier, up }     čist prolaz kroz zid (up: množilac je porastao)
 *   { type: 'smash', obstacle, damage, hp, lost } udarac u kocku (lost: prekinut combo)
 *   { type: 'blocked', obstacle }                 štit je uhvatio izuzetak (bez štete)
 *   { type: 'pickup', obstacle, pickup, hp }      pokupljen pickup
 *   { type: 'wreck', progress }                   HP je pao na nulu
 *   { type: 'course-clear', hp, maxHp }           kraj staze
 */

const lerp = (a, b, t) => a + (b - a) * t
const round1 = (value) => Math.round(value * 10) / 10

function pick(items, weightOf = (item) => item.weight) {
  const total = items.reduce((sum, item) => sum + weightOf(item), 0)
  let roll = Math.random() * total
  for (const item of items) {
    roll -= weightOf(item)
    if (roll <= 0) return item
  }
  return items[0]
}

function shuffle(list) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/** Zidovi od start do end: razmak i broj kocki rastu kroz stazu, rupa ponekad ima pickup. */
function createCourse(start, end, config) {
  const C = config.final.course
  const items = []
  let id = 0
  let wall = 0
  for (let z = start; z < end - C.spacing.end / 2; wall++) {
    const t = (z - start) / (end - start)
    const weights = C.cubes.start.map((w, i) => lerp(w, C.cubes.end[i], t))
    if (wall < C.safeWalls) weights[2] = 0
    const count = 1 + pick([0, 1, 2], (i) => weights[i])
    const lanes = shuffle(config.lanes)
    for (const lane of lanes.slice(0, count)) {
      items.push({ id: id++, wall, z, lane, kind: 'cube', type: pick(C.types), resolved: null })
    }
    const free = lanes.slice(count)
    if (free.length > 0 && Math.random() < C.pickupChance) {
      items.push({ id: id++, wall, z, lane: free[0], kind: 'pickup', pickup: pick(C.pickups), resolved: null })
    }
    z += lerp(C.spacing.start, C.spacing.end, t)
  }
  return items
}

export function createObstaclePhase(state, config) {
  const C = config.final.course
  const vehicle = state.vehicle
  const start = state.distance + C.approach
  const length = Math.min(C.maxLength, C.base + vehicle.fuel * C.perFuel)
  const end = start + length
  const obstacles = createCourse(start, end, config)
  const maxHp = round1(C.baseHp + vehicle.durability)

  let hp = maxHp
  let mode = 'drive' // 'drive' → 'wrecked' | 'clear'
  let wall = 0 // sledeći zid
  let streak = 0
  let shield = false
  const stats = { smashed: 0, dodged: 0, blocked: 0, maxStreak: 0, walls: 0 }
  const pickups = {}
  const damageBy = {}

  const progress = () => Math.max(0, Math.min(1, (state.distance - start) / length))
  const multiplier = (n) => Math.min(C.streakMax, 1 + 0.5 * Math.floor(n / C.streakStep))

  /** Vozilo je stiglo do zida: šta je u njegovoj traci (kocka, pickup ili ništa). */
  function passWall(items, lane, events) {
    stats.walls++
    let clean = true
    for (const item of items) {
      if (item.lane !== lane) {
        item.resolved = 'passed'
        continue
      }
      if (item.kind === 'pickup') {
        item.resolved = 'picked'
        pickups[item.pickup.id] = (pickups[item.pickup.id] ?? 0) + 1
        if (item.pickup.hp) hp = Math.min(maxHp, round1(hp + item.pickup.hp))
        if (item.pickup.id === 'shield') shield = true
        events.push({ type: 'pickup', obstacle: item, pickup: item.pickup, hp })
      } else if (shield) {
        shield = false
        item.resolved = 'blocked'
        stats.blocked++
        events.push({ type: 'blocked', obstacle: item })
      } else {
        clean = false
        item.resolved = 'smashed'
        stats.smashed++
        hp = Math.max(0, round1(hp - item.type.damage))
        state.speed *= 1 - C.knock
        damageBy[item.type.id] = (damageBy[item.type.id] ?? 0) + 1
        events.push({ type: 'smash', obstacle: item, damage: item.type.damage, hp, lost: streak })
      }
    }
    if (clean) {
      const before = multiplier(streak)
      streak++
      stats.dodged++
      stats.maxStreak = Math.max(stats.maxStreak, streak)
      events.push({ type: 'dodge', streak, multiplier: multiplier(streak), up: multiplier(streak) > before })
    } else {
      streak = 0
    }
  }

  return {
    kind: 'obstacles',

    update(dt) {
      const events = []
      if (mode === 'wrecked') {
        // Uništeno vozilo se zaustavlja.
        state.speed *= Math.exp(-3 * dt)
        state.distance += state.speed * dt
        return events
      }
      drive(state, dt, config, C.speedRamp * progress())
      if (mode !== 'drive') return events

      const lane = currentLane(state, config)
      while (true) {
        const items = obstacles.filter((o) => o.wall === wall)
        if (items.length === 0 || state.distance < items[0].z) break
        wall++
        passWall(items, lane, events)
        if (hp <= 0) {
          mode = 'wrecked'
          events.push({ type: 'wreck', progress: progress() })
          return events
        }
      }
      if (state.distance >= end) {
        mode = 'clear'
        events.push({ type: 'course-clear', hp, maxHp })
      }
      return events
    },

    view() {
      return {
        kind: 'obstacles',
        mode,
        obstacles,
        start,
        end,
        hp,
        maxHp,
        length,
        progress: progress(),
        shield,
        streak,
        multiplier: multiplier(streak),
      }
    },

    summary() {
      return {
        ...stats,
        hp,
        maxHp,
        pickups: { ...pickups },
        damageBy: { ...damageBy },
        length: Math.round(length),
        progress: Math.round(progress() * 100),
        wrecked: mode === 'wrecked',
        cleared: mode === 'clear',
      }
    },
  }
}
