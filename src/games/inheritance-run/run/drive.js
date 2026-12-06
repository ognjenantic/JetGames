/*
 * Vožnja zajednička za sve faze: kretanje napred brzinom vozila (u granicama
 * config.run.minSpeed / maxSpeed) i bočno sustizanje ciljne trake (config.run.handling).
 *
 * `state` je deljeno stanje vožnje iz runController-a:
 *   { vehicle, distance, elapsed, lane, x, vx, y, speed, changedAt }
 */

/** Najbliža traka stvarnom bočnom položaju (ne ciljna). */
export function currentLane(state, config) {
  const lanes = config.lanes
  return Math.min(lanes[lanes.length - 1], Math.max(lanes[0], Math.round(state.x)))
}

/** Promena ciljne trake za jedan korak levo (-1) ili desno (1). */
export function steer(state, dir, config) {
  const lanes = config.lanes
  const next = Math.min(lanes[lanes.length - 1], Math.max(lanes[0], state.lane + dir))
  const blocked = next === state.lane
  state.lane = next
  return [{ type: 'steer', lane: next, blocked }]
}

/** Bočno kretanje ka ciljnoj traci. */
export function strafe(state, dt, config) {
  const before = state.x
  state.x += (state.lane - state.x) * Math.min(1, dt * config.run.handling)
  state.vx = dt > 0 ? (state.x - before) / dt : 0
}

/**
 * Jedan korak vožnje po tlu: brzina sustiže brzinu vozila, pa napred i bočno.
 * `bonus` se dodaje na ograničenu brzinu (staza sa preprekama sve brža).
 */
export function drive(state, dt, config, bonus = 0) {
  const { minSpeed, maxSpeed, accel } = config.run
  const target = Math.min(maxSpeed, Math.max(minSpeed, state.vehicle.speed)) + bonus
  state.speed += (target - state.speed) * Math.min(1, dt * accel)
  state.distance += state.speed * dt
  strafe(state, dt, config)
}
