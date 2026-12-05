import { drive, strafe } from './drive.js'

/*
 * LAUNCH: vozilo se zaleti, popne uz rampu i poleti. Daljina i visina leta zavise
 * od statistika: brzina odlaska je speedK * √LaunchPower (lako i brzo = dalje), a ugao
 * raste sa Lift-om (Jump()). U vazduhu svaki Fuel je jedan boost (Space / ↑ / tap),
 * najviše boost.max po letu.
 * Posle sletanja vozilo proklizava do zaustavljanja.
 *
 * Fizika je jednostavan kosi hitac sa gravitacijom, u malim fiksnim koracima
 * (STEP), da ishod ne zavisi od broja frejmova u sekundi.
 *
 * Faze (mode): 'approach' (ka rampi i uz nju) → 'air' → 'skid' → 'done'.
 * Događaji:
 *   { type: 'takeoff', power, angle, speed }
 *   { type: 'boost', left }                       boost u vazduhu (left: preostali Fuel)
 *   { type: 'marker', meters }                    let je prešao oznaku daljine
 *   { type: 'land', meters, height }              sletanje (daljina od kraja rampe, najveća visina)
 *   { type: 'stopped', meters, height }           vozilo je stalo, faza je gotova
 */
const STEP = 1 / 240
const DEG = Math.PI / 180

export function createLaunchPhase(state, config) {
  const L = config.final.launch
  const rampStart = state.distance + L.approach
  const rampEnd = rampStart + L.rampLength
  const vehicle = state.vehicle

  let mode = 'approach'
  let vForward = 0
  let vUp = 0
  let height = 0
  let meters = 0
  let nextMarker = L.markerEvery
  let fuel = Math.min(L.boost.max, Math.floor(vehicle.fuel))
  let boosts = 0
  let cooldown = 0
  let takeoff = null

  function lift(events) {
    const power = vehicle.launchPower
    const speed = L.speedK * Math.sqrt(Math.max(0, power))
    const angle = Math.min(L.maxAngle, L.baseAngle + vehicle.lift * L.liftAngle)
    vForward = speed * Math.cos(angle * DEG)
    vUp = speed * Math.sin(angle * DEG)
    state.y = L.rampHeight
    mode = 'air'
    takeoff = { power: Math.round(power * 10) / 10, angle: Math.round(angle), speed: Math.round(speed * 10) / 10 }
    events.push({ type: 'takeoff', ...takeoff })
  }

  function fly(dt, events) {
    for (let t = 0; t < dt; t += STEP) {
      const h = Math.min(STEP, dt - t)
      state.distance += vForward * h
      state.y += vUp * h
      vUp -= L.gravity * h
      height = Math.max(height, state.y)
      if (state.y <= 0 && vUp < 0) {
        state.y = 0
        meters = state.distance - rampEnd
        mode = 'skid'
        events.push({ type: 'land', meters: Math.round(meters * 10) / 10, height: Math.round(height * 10) / 10 })
        return
      }
    }
    const flown = state.distance - rampEnd
    while (flown >= nextMarker) {
      events.push({ type: 'marker', meters: nextMarker })
      nextMarker += L.markerEvery
    }
  }

  return {
    kind: 'launch',

    update(dt) {
      const events = []
      cooldown = Math.max(0, cooldown - dt)
      if (mode === 'approach') {
        drive(state, dt, config)
        // Na rampi visina raste linearno do vrha.
        state.y = Math.max(0, Math.min(1, (state.distance - rampStart) / L.rampLength)) * L.rampHeight
        if (state.distance >= rampEnd) lift(events)
      } else if (mode === 'air') {
        strafe(state, dt)
        fly(dt, events)
        state.speed = vForward
      } else if (mode === 'skid') {
        vForward *= Math.exp(-L.skidFriction * dt)
        state.distance += vForward * dt
        state.speed = vForward
        strafe(state, dt)
        if (vForward < 0.6) {
          mode = 'done'
          events.push({ type: 'stopped', meters: Math.round(meters * 10) / 10, height: Math.round(height * 10) / 10 })
        }
      }
      return events
    },

    /** Boost u vazduhu: troši jedan Fuel. */
    action() {
      if (mode !== 'air' || fuel <= 0 || cooldown > 0) return []
      fuel--
      boosts++
      cooldown = L.boost.cooldown
      vUp = Math.max(vUp, 0) + L.boost.vy
      vForward += L.boost.vx
      return [{ type: 'boost', left: fuel }]
    },

    /** Da li tap u ovom trenutku znači boost (umesto skretanja). */
    tapIsAction: () => mode === 'air',

    view() {
      return {
        kind: 'launch',
        mode,
        ramp: { start: rampStart, end: rampEnd, height: L.rampHeight },
        takeoffZ: rampEnd,
        markerEvery: L.markerEvery,
        meters: mode === 'air' ? state.distance - rampEnd : meters,
        height,
        fuel,
      }
    },

    summary() {
      return {
        phase: 'launch',
        meters: Math.round(meters * 10) / 10,
        height: Math.round(height * 10) / 10,
        boosts,
        takeoff,
        landed: mode === 'skid' || mode === 'done',
      }
    },
  }
}
