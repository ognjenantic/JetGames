import { drive } from './drive.js'

/*
 * OBSTACLES: vozilo vozi kroz stazu punu prepreka (C# izuzeci) i igrač ih
 * zaobilazi promenom trake. HP je baseHp + Durability (virtual svojstvo, neke klase
 * ga override-uju), Handling određuje koliko brzo vozilo menja traku, a dužina staze
 * raste sa Fuel-om. HP na nuli: vozilo je uništeno, faza se završava.
 *
 * Događaji:
 *   { type: 'dodge', obstacle }              prepreka je zaobiđena
 *   { type: 'hit', obstacle, damage, hp }    udarac u prepreku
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

/** Redovi prepreka: svaki blokira jednu ili dve trake (nikad sve tri), češće dve pred kraj. */
function createObstacles(start, end, config) {
  const C = config.final.course
  const lanes = config.lanes
  const obstacles = []
  let id = 0
  for (let z = start; z < end - C.rowSpacing / 2; z += C.rowSpacing) {
    const progress = (z - start) / (end - start)
    const chance = C.doubleChance[0] + (C.doubleChance[1] - C.doubleChance[0]) * progress
    const count = Math.random() < chance ? 2 : 1
    const free = [...lanes].sort(() => Math.random() - 0.5)
    for (const lane of free.slice(0, count)) obstacles.push({ id: id++, z, lane, type: pickType(C.types), resolved: null })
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
  let passed = 0
  let hits = 0
  const damageBy = {}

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

      for (const obstacle of obstacles) {
        if (obstacle.resolved || state.distance < obstacle.z) continue
        if (Math.abs(state.x - obstacle.lane) < C.hitWidth) {
          obstacle.resolved = 'hit'
          hits++
          hp = Math.max(0, Math.round((hp - obstacle.type.damage) * 10) / 10)
          damageBy[obstacle.type.id] = (damageBy[obstacle.type.id] ?? 0) + 1
          events.push({ type: 'hit', obstacle, damage: obstacle.type.damage, hp })
          if (hp <= 0) {
            mode = 'wrecked'
            events.push({ type: 'wreck', progress: (state.distance - start) / length })
            return events
          }
        } else {
          obstacle.resolved = 'dodged'
          passed++
          events.push({ type: 'dodge', obstacle })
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
      return {
        kind: 'obstacles',
        mode,
        obstacles,
        start,
        end,
        hp,
        maxHp,
        progress: Math.max(0, Math.min(1, (state.distance - start) / length)),
      }
    },

    summary() {
      return {
        phase: 'obstacles',
        passed,
        hits,
        hp,
        maxHp,
        damageBy,
        length: Math.round(length),
        progress: Math.round(Math.max(0, Math.min(1, (state.distance - start) / length)) * 100),
        wrecked: mode === 'wrecked',
        cleared: mode === 'clear',
      }
    },
  }
}
