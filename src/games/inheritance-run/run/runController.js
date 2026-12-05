import { statsOf } from '../vehicles/codegen.js'
import { ROOT, createVehicle, tierOf, validateRegistry } from '../vehicles/registry.js'
import { steer } from './drive.js'
import { createGatePhase } from './gatePhase.js'
import { createFinalPhase, propertyFrames } from './phaseManager.js'

/*
 * RunController: vodi jednu vožnju kroz faze. Prvo faza kapija (gatePhase.js:
 * nasleđivanje, metode, račvanje), pa završna faza koju igrač izabere na račvanju
 * (launchPhase.js ili obstaclePhase.js, preko phaseManager.js). Ne zna za canvas
 * ni za React: update(dt), steer(dir) i action() vraćaju događaje, index.jsx ih
 * prevodi u skor i zvuk, a renderer crta view().
 *
 * Deljeno stanje vožnje (`state`) menjaju faze: vozilo (instanca klase iz registra),
 * pređeni put, traka, bočni položaj, visina, brzina.
 *
 * Događaji:
 *   { type: 'steer', lane, blocked }      promena trake (blocked: već je na ivici)
 *   { type: 'gate', row, gate }           prolazak kroz kapiju
 *   { type: 'evolve', from, to, tier }    vozilo je postalo izvedena klasa
 *   { type: 'seal', id }                  klasa je zapečaćena
 *   { type: 'call', gate, frames }        pozvana metoda (frames: okviri izvršenih implementacija)
 *   { type: 'fork', gate, phase, recommended, frames }   početak završne faze
 *   + događaji završne faze (takeoff, boost, marker, land, stopped / dodge, hit, wreck, course-clear)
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
    y: 0, // visina vozila iznad tla (rampa, let)
    speed: Math.max(config.run.minSpeed, vehicle.speed),
    changedAt: -10, // kada je vozilo poslednji put promenilo klasu (za animaciju)
  }
  const gates = createGatePhase(state, config)
  let final = null
  let done = false

  /** Kraj vožnje po događaju završne faze. */
  const DONE = { stopped: 'completed', 'course-clear': 'completed', wreck: 'failed' }

  return {
    steer(dir) {
      if (done || final?.tapIsAction()) return []
      return steer(state, dir, config)
    },

    /** Akcija (Space / ↑ / tap u vazduhu): boost u LAUNCH fazi. */
    action() {
      return done || !final ? [] : final.action()
    },

    /** Da li tap trenutno znači akciju (boost), a ne skretanje. */
    tapIsAction: () => Boolean(final?.tapIsAction()),

    update(dt) {
      if (done) return []
      state.elapsed += dt
      if (!final) {
        const events = gates.update(dt)
        const fork = events.find((e) => e.type === 'fork')
        if (fork) {
          final = createFinalPhase(fork.phase, state, config)
          fork.frames = propertyFrames(state.vehicle, fork.phase === 'launch' ? 'launchPower' : 'durability')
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
