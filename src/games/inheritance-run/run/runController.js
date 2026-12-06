import { statsOf } from '../vehicles/codegen.js'
import { ROOT, createVehicle, tierOf, validateRegistry } from '../vehicles/registry.js'
import { steer } from './drive.js'
import { createGatePhase } from './gatePhase.js'
import { createObstaclePhase } from './obstaclePhase.js'
import { propertyFrames } from './phaseManager.js'

/*
 * RunController: vodi jednu vožnju kroz faze. Prvo faza kapija (gatePhase.js:
 * nasleđivanje i pozivi metoda), pa staza sa preprekama (obstaclePhase.js). Ne zna za
 * canvas ni za React: update(dt) i steer(dir) vraćaju događaje, index.jsx ih
 * prevodi u skor i zvuk, a renderer crta view().
 *
 * Deljeno stanje vožnje (`state`) menjaju faze: vozilo (instanca klase iz registra),
 * pređeni put, traka, bočni položaj, visina, brzina.
 *
 * Događaji:
 *   { type: 'steer', lane, blocked }      promena trake (blocked: već je na ivici)
 *   { type: 'gate', row, gate }           prolazak kroz kapiju
 *   { type: 'evolve', from, to, tier }    vozilo je postalo izvedena klasa
 *   { type: 'call', gate, frames }        pozvana metoda (frames: okviri izvršenih implementacija)
 *   { type: 'course', frames, hp, length }   početak staze (frames: čitanje vehicle.Durability)
 *   + događaji staze (dodge, smash, blocked, pickup, wreck, course-clear)
 *   { type: 'done', reason }              vožnja je gotova ('completed' ili 'failed')
 */
export function createRunController(config) {
  if (import.meta.env?.DEV) validateRegistry(config)

  const vehicle = createVehicle(ROOT, config)
  const state = {
    vehicle,
    distance: 0,
    elapsed: 0,
    lane: 0, // ciljna traka
    x: 0, // stvarni bočni položaj, sustiže traku
    vx: 0, // bočna brzina (za naginjanje vozila)
    y: 0, // visina vozila iznad tla (crtanje; vozilo je uvek na tlu)
    speed: Math.max(config.run.minSpeed, vehicle.speed),
    changedAt: -10, // kada je vozilo poslednji put promenilo klasu (za animaciju)
  }
  const gates = createGatePhase(state, config)
  let final = null
  let done = false

  /** Kraj vožnje po događaju staze. */
  const DONE = { 'course-clear': 'completed', wreck: 'failed' }

  return {
    steer(dir) {
      if (done) return []
      return steer(state, dir, config)
    },

    update(dt) {
      state.elapsed += dt
      if (done) {
        // Posle kraja vozilo i dalje ide (kroz cilj, ili se uništeno zaustavlja), bez događaja.
        final?.update(dt)
        return []
      }
      if (!final) {
        const events = gates.update(dt)
        if (events.some((e) => e.type === 'gates-done')) {
          final = createObstaclePhase(state, config)
          const { hp, length } = final.view()
          events.push({ type: 'course', frames: propertyFrames(state.vehicle, 'durability'), hp, length })
        }
        return events
      }
      const events = final.update(dt)
      for (const event of events) {
        if (DONE[event.type]) {
          done = true
          events.push({ type: 'done', reason: DONE[event.type] })
          break
        }
      }
      return events
    },

    /** Trenutno vozilo (instanca klase iz registra), za code panel. */
    vehicle: () => state.vehicle,

    /** Sve što renderer treba za jedan frejm (samo čitanje). */
    view() {
      return {
        distance: state.distance,
        elapsed: state.elapsed,
        lane: state.lane,
        x: state.x,
        vx: state.vx,
        y: state.y,
        speed: state.speed,
        rows: gates.rows,
        next: gates.next(),
        final: final?.view() ?? null,
        look: state.vehicle.type.look,
        plate: state.vehicle.type.id,
        sealed: state.vehicle.isSealed,
        changedAt: state.changedAt,
      }
    },

    summary() {
      return {
        choices: [...gates.choices],
        vehicle: state.vehicle.type.id,
        tier: tierOf(state.vehicle.type),
        sealed: state.vehicle.isSealed,
        stats: statsOf(state.vehicle),
        distance: Math.round(state.distance),
        final: final?.summary() ?? null,
      }
    },
  }
}
