import { currentLane, drive } from './drive.js'

/*
 * OBSTACLES: staza puna zidova od kocki (C# izuzeci) preko sve tri trake, pa se ne
 * mogu zaobići: vozilo probija kocku u svojoj traci. Svaka kocka odnosi HP po vrsti
 * izuzetka i malo uspori vozilo; skretanjem se bira koju kocku probiti (slabiji
 * izuzetak je jeftiniji). HP je baseHp + Durability (virtual svojstvo, neke klase ga
 * override-uju), a dužina staze raste sa Fuel-om. HP na nuli: vozilo je uništeno.
 *
 * Događaji:
 *   { type: 'smash', obstacle, damage, hp }  vozilo je probilo kocku
 *   { type: 'wreck', progress }              HP je pao na nulu
 *   { type: 'course-clear', hp, maxHp }      kraj staze
 */
function pickType(types) {
  const total = types.reduce((sum, t) => sum + t.weight, 0)
  let roll = Math.random() * total
  for (const type of types) {
    roll -= type.weight
    if (roll <= 0) return type
  }
  return types[0]
}

/** Zidovi: u svakom redu po jedna kocka u svakoj traci, vrsta izuzetka je nasumična. */
function createObstacles(start, end, config) {
  const C = config.final.course
  const obstacles = []
  let id = 0
  for (let z = start; z < end - C.rowSpacing / 2; z += C.rowSpacing) {
    for (const lane of config.lanes) obstacles.push({ id: id++, z, lane, type: pickType(C.types), resolved: null })
  }
  return obstacles
}

export function createObstaclePhase(state, config) {
  const C = config.final.course
  const vehicle = state.vehicle
  const start = state.distance + C.approach
  const length = Math.min(C.maxLength, C.base + vehicle.fuel * C.perFuel)
  const end = start + length
  const obstacles = createObstacles(start, end, config)
  const maxHp = Math.round((C.baseHp + vehicle.durability) * 10) / 10

  let hp = maxHp
  let mode = 'drive' // 'drive' → 'wrecked' | 'clear'
  let smashed = 0
  const damageBy = {}

  const progress = () => Math.max(0, Math.min(1, (state.distance - start) / length))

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
      drive(state, dt, config)
      if (mode !== 'drive') return events

      const lane = currentLane(state, config)
      for (const obstacle of obstacles) {
        if (obstacle.resolved || state.distance < obstacle.z) continue
        if (obstacle.lane !== lane) {
          obstacle.resolved = 'passed'
          continue
        }
        obstacle.resolved = 'smashed'
        smashed++
        hp = Math.max(0, Math.round((hp - obstacle.type.damage) * 10) / 10)
        state.speed *= 1 - C.knock
        damageBy[obstacle.type.id] = (damageBy[obstacle.type.id] ?? 0) + 1
        events.push({ type: 'smash', obstacle, damage: obstacle.type.damage, hp })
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

    action: () => [],
    tapIsAction: () => false,

    view() {
      return { kind: 'obstacles', mode, obstacles, start, end, hp, maxHp, progress: progress() }
    },

    summary() {
      return {
        phase: 'obstacles',
        smashed,
        hp,
        maxHp,
        damageBy,
        length: Math.round(length),
        progress: Math.round(progress() * 100),
        wrecked: mode === 'wrecked',
        cleared: mode === 'clear',
      }
    },
  }
}
