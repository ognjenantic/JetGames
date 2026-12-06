import { currentLane, drive } from './drive.js'

/*
 * Beskonačna staza sa preprekama (posle kapija). Traje dok ne istekne vreme partije
 * ili HP padne na nulu. Zidovi od kocki (C# izuzeci) stoje preko staze, a slobodna
 * traka u zidu je rupa: zid pređen kroz rupu je čist prolaz i gradi combo (množilac na
 * svaka config.final.course.streakStep), udarac odnosi HP po vrsti izuzetka i prekida
 * combo (brzinu ne dira). Zid od tri kocke nema rupu, pa se bira najslabija kocka.
 *
 * Zidovi se prave unapred, malo ispred vozila. Sa pređenim putem (do `ramp` metara)
 * razmak zidova se smanjuje, a zidova bez rupe je sve više; brzina raste i dalje.
 *
 * U rupi ponekad stoji power-up (config.final.course.pickups):
 *   heal    GC.Collect()     vraća HP (do punog)
 *   shield  try { }          sledeći izuzetak se hvata bez štete
 *   double  Parallel.For()   duplo poena za čiste prolaze, `time` sekundi
 *   slow    Thread.Sleep()   vožnja usporena na `factor`, `time` sekundi
 *
 * HP je Armor vozila (iz klase i pozvanih metoda).
 *
 * Stavka staze je { id, wall, z, lane, kind: 'cube' | 'pickup', type | pickup, resolved }.
 *
 * Događaji:
 *   { type: 'dodge', streak, multiplier, up, speed, double }   čist prolaz (up: množilac je porastao)
 *   { type: 'smash', obstacle, damage, hp, lost }               udarac u kocku (lost: prekinut combo)
 *   { type: 'blocked', obstacle }                               štit je uhvatio izuzetak (bez štete)
 *   { type: 'pickup', obstacle, pickup, hp }                    pokupljen power-up
 *   { type: 'wreck', distance }                                 HP je pao na nulu
 */

const AHEAD = 190 // koliko daleko ispred vozila zidovi već postoje
const BEHIND = 12 // stavke iza vozila se brišu

const lerp = (a, b, t) => a + (b - a) * t
const clamp01 = (v) => Math.min(1, Math.max(0, v))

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

export function createObstaclePhase(state, config) {
  const C = config.final.course
  const start = state.distance + C.approach
  const maxHp = Math.round(state.vehicle.armor)
  const obstacles = []

  let hp = maxHp
  let mode = 'drive' // 'drive' → 'wrecked'
  let nextZ = start // gde dolazi sledeći napravljen zid
  let built = 0 // broj napravljenih zidova
  let wall = 0 // sledeći zid do kog vozilo stiže
  let nextId = 0
  let streak = 0
  let shield = false
  const timers = { double: 0, slow: 0 } // preostale sekunde efekata koji traju
  const stats = { walls: 0, dodged: 0, smashed: 0, blocked: 0, maxStreak: 0, maxSpeed: 0 }
  const pickups = {}
  const damageBy = {}

  /** Koliko je staza otežana: 0 na početku, 1 posle `ramp` metara. */
  const hardness = (z) => clamp01((z - start) / C.ramp)
  const multiplier = (n) => Math.min(C.streakMax, 1 + 0.5 * Math.floor(n / C.streakStep))
  const pickupById = Object.fromEntries(C.pickups.map((p) => [p.id, p]))

  /** Pravi zidove dok ne pokriju AHEAD metara ispred vozila. */
  function buildAhead() {
    while (nextZ < state.distance + AHEAD) {
      const t = hardness(nextZ)
      const weights = C.cubes.start.map((w, i) => lerp(w, C.cubes.end[i], t))
      if (built < C.safeWalls) weights[2] = 0
      const count = 1 + pick([0, 1, 2], (i) => weights[i])
      const lanes = shuffle(config.lanes)
      for (const lane of lanes.slice(0, count)) {
        obstacles.push({ id: nextId++, wall: built, z: nextZ, lane, kind: 'cube', type: pick(C.types), resolved: null })
      }
      const free = lanes.slice(count)
      if (free.length > 0 && Math.random() < C.pickupChance) {
        obstacles.push({ id: nextId++, wall: built, z: nextZ, lane: free[0], kind: 'pickup', pickup: pick(C.pickups), resolved: null })
      }
      built++
      nextZ += lerp(C.spacing.start, C.spacing.end, t)
    }
  }
  buildAhead()

  /**
   * Brzina staze: brzina vozila + ubrzanje po pređenom putu. Po njoj se računaju poeni, pa
   * Thread.Sleep() (usporenje) ne smanjuje poene, a udarac ne uspori vozilo: brzina se ne kažnjava.
   */
  const courseSpeed = () =>
    Math.min(config.run.maxSpeed, state.vehicle.speed + (C.speedRamp * Math.max(0, state.distance - start)) / C.ramp)

  /** Dodatak na brzinu vozila za drive(): brzina staze, usporena uz Thread.Sleep(). */
  function speedBonus() {
    const slow = timers.slow > 0 ? pickupById.slow.factor : 1
    return courseSpeed() * slow - state.vehicle.speed
  }

  function take(item, events) {
    const p = item.pickup
    item.resolved = 'picked'
    pickups[p.id] = (pickups[p.id] ?? 0) + 1
    if (p.hp) hp = Math.min(maxHp, hp + p.hp)
    if (p.id === 'shield') shield = true
    if (p.time) timers[p.id] = p.time
    events.push({ type: 'pickup', obstacle: item, pickup: p, hp })
  }

  /** Vozilo je stiglo do zida: šta je u njegovoj traci (kocka, power-up ili ništa). */
  function passWall(items, lane, events) {
    stats.walls++
    let clean = true
    for (const item of items) {
      if (item.lane !== lane) {
        item.resolved = 'passed'
      } else if (item.kind === 'pickup') {
        take(item, events)
      } else if (shield) {
        shield = false
        item.resolved = 'blocked'
        stats.blocked++
        events.push({ type: 'blocked', obstacle: item })
      } else {
        clean = false
        item.resolved = 'smashed'
        stats.smashed++
        hp = Math.max(0, hp - item.type.damage)
        damageBy[item.type.id] = (damageBy[item.type.id] ?? 0) + 1
        events.push({ type: 'smash', obstacle: item, damage: item.type.damage, hp, lost: streak })
      }
    }
    if (clean) {
      const before = multiplier(streak)
      streak++
      stats.dodged++
      stats.maxStreak = Math.max(stats.maxStreak, streak)
      events.push({
        type: 'dodge',
        streak,
        multiplier: multiplier(streak),
        up: multiplier(streak) > before,
        speed: courseSpeed(),
        double: timers.double > 0,
      })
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
      for (const key of Object.keys(timers)) timers[key] = Math.max(0, timers[key] - dt)
      drive(state, dt, config, speedBonus())
      stats.maxSpeed = Math.max(stats.maxSpeed, state.speed)

      const lane = currentLane(state, config)
      while (true) {
        const items = obstacles.filter((o) => o.wall === wall)
        if (items.length === 0 || state.distance < items[0].z) break
        wall++
        passWall(items, lane, events)
        if (hp <= 0) {
          mode = 'wrecked'
          events.push({ type: 'wreck', distance: Math.round(state.distance - start) })
          return events
        }
      }
      // Stari zidovi iza vozila se brišu, novi se prave ispred.
      while (obstacles.length && obstacles[0].z < state.distance - BEHIND) obstacles.shift()
      buildAhead()
      return events
    },

    view() {
      return {
        kind: 'obstacles',
        mode,
        obstacles,
        start,
        hp,
        maxHp,
        meters: Math.max(0, Math.round(state.distance - start)),
        speed: state.speed,
        scoreSpeed: courseSpeed(),
        shield,
        double: timers.double,
        slow: timers.slow,
        streak,
        multiplier: multiplier(streak),
      }
    },

    summary() {
      return {
        ...stats,
        maxSpeed: Math.round(stats.maxSpeed),
        hp,
        maxHp,
        meters: Math.max(0, Math.round(state.distance - start)),
        pickups: { ...pickups },
        damageBy: { ...damageBy },
        wrecked: mode === 'wrecked',
      }
    },
  }
}
