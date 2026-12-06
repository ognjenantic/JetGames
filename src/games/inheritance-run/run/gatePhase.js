import { createInheritanceRow } from '../gates/rowGenerator.js'
import { createVehicle, getType, tierOf } from '../vehicles/registry.js'
import { currentLane, drive } from './drive.js'

/*
 * Faza kapija: najviše config.track.rows redova nasleđivanja. Sledeći red se pravi tek
 * kad se prođe prethodni, jer zavisi od izbora; kad ga nema (dosta redova, ili je klasa
 * list stabla), kapije su gotove i počinje staza sa preprekama.
 *
 * Kapija nasleđivanja pravi novu instancu izvedene klase (JS objekat ne može da
 * promeni klasu u letu, kao ni C# objekat) i na njoj ponavlja ranije pozvane metode,
 * pa override-i nove klase menjaju i stare izbore. Kapija metode (slobodna traka)
 * poziva metodu na vozilu (virtual).
 *
 * Događaji: gate, evolve, call (vidi runController.js) i
 *   { type: 'gates-done' }   poslednja kapija je prođena
 */
export function createGatePhase(state, config) {
  const rows = []
  const choices = []
  let done = false

  /** Sledeći red nasleđivanja na udaljenosti z, ili kraj kapija. */
  function pushRow(z) {
    if (rows.length >= config.track.rows) return false
    // Prvi red postoji od starta; ostali se "kompajliraju" na stazi kad nastanu.
    const bornAt = rows.length === 0 ? -10 : state.elapsed
    const row = createInheritanceRow({ vehicle: state.vehicle, z, index: rows.length, config, bornAt })
    if (!row) return false
    rows.push(row)
    return true
  }
  pushRow(config.track.firstRow)

  const next = () => rows.find((row) => row.chosen === undefined) ?? null

  function pass(row, events) {
    const gate = row.gates.find((g) => g.lane === currentLane(state, config))
    row.chosen = gate.id
    const vehicle = state.vehicle
    const from = vehicle.type.id
    events.push({ type: 'gate', row, gate })

    if (gate.kind === 'inheritance') {
      state.vehicle = createVehicle(getType(gate.target), config, vehicle.history)
      state.changedAt = state.elapsed
      events.push({ type: 'evolve', from, to: state.vehicle.type.id, tier: tierOf(state.vehicle.type) })
    } else if (gate.kind === 'method') {
      events.push({ type: 'call', gate, frames: vehicle.call(gate.method) })
    }
    choices.push({ row: row.id, kind: gate.kind, code: gate.code, from, to: state.vehicle.type.id })
    if (!pushRow(row.z + config.track.rowSpacing)) {
      done = true
      events.push({ type: 'gates-done' })
    }
  }

  return {
    rows,
    choices,
    next,

    update(dt) {
      const events = []
      drive(state, dt, config)
      for (let row = next(); row && !done && state.distance >= row.z; row = next()) pass(row, events)
      return events
    },

    view: () => null,
  }
}
