import { createForkRow, createInheritanceRow, createMethodRow } from '../gates/rowGenerator.js'
import { createVehicle, getType, tierOf } from '../vehicles/registry.js'
import { currentLane, drive } from './drive.js'
import { recommendPhase } from './phaseManager.js'

/**
 * Raspored redova za jednu partiju: prvi je uvek nasleđivanje, a redovi metoda
 * (nasumičan broj iz config.track.rows.method = [min, max]) se ubacuju na nasumična
 * mesta posle njega.
 */
export function createSchedule(config) {
  const { inheritance, method } = config.track.rows
  const [min, max] = method
  const count = min + Math.floor(Math.random() * (max - min + 1))
  const schedule = Array.from({ length: inheritance }, () => 'inheritance')
  for (let i = 0; i < count; i++) {
    const at = 1 + Math.floor(Math.random() * schedule.length)
    schedule.splice(at, 0, 'method')
  }
  return schedule
}

/*
 * Faza kapija: redovi po rasporedu (createSchedule), pa račvanje ka završnoj fazi.
 * Sledeći red se pravi tek kad se prođe prethodni, jer zavisi od izbora.
 *
 * Kapija nasleđivanja pravi novu instancu izvedene klase (JS objekat ne može da
 * promeni klasu u letu, kao ni C# objekat) i na njoj ponavlja ranije pozvane metode,
 * pa override-i nove klase menjaju i stare izbore. Kapija metode poziva metodu na
 * vozilu (virtual ili base).
 *
 * Događaji: gate, evolve, call (vidi runController.js) i
 *   { type: 'fork', gate, phase, recommended }   izabrana završna faza
 */
export function createGatePhase(state, config) {
  const rows = []
  const choices = []
  const schedule = createSchedule(config)
  let rowCount = 0

  /** Sledeći red po rasporedu (nemoguć red nasleđivanja postaje red metoda), pa račvanje. */
  function pushRow(z) {
    // Prvi red postoji od starta; ostali se "kompajliraju" na stazi kad nastanu.
    const options = { vehicle: state.vehicle, z, index: rowCount, config, bornAt: rowCount === 0 ? -10 : state.elapsed }
    const kind = schedule[rowCount]
    let row
    if (kind === undefined) row = createForkRow({ ...options, recommended: recommendPhase(state.vehicle, config) })
    else row = (kind === 'inheritance' && createInheritanceRow(options)) || createMethodRow(options)
    rows.push(row)
    rowCount++
  }
  pushRow(config.track.firstRow)

  const next = () => rows.find((row) => row.chosen === undefined) ?? null

  function pass(row, events) {
    const gate = row.gates.find((g) => g.lane === currentLane(state, config))
    row.chosen = gate.id
    const vehicle = state.vehicle
    const from = vehicle.type.id
    events.push({ type: 'gate', row, gate })

    if (gate.kind === 'phase') {
      const phase = gate.phase === 'auto' ? row.recommended : gate.phase
      choices.push({ row: row.id, kind: 'phase', code: gate.code, from, to: from, phase })
      events.push({ type: 'fork', gate, phase, recommended: row.recommended })
      return
    }

    if (gate.kind === 'inheritance') {
      state.vehicle = createVehicle(getType(gate.target), config, vehicle.history)
      state.changedAt = state.elapsed
      events.push({ type: 'evolve', from, to: state.vehicle.type.id, tier: tierOf(state.vehicle.type) })
    } else if (gate.kind === 'method') {
      const frames = gate.mode === 'base' ? vehicle.callBase(gate.method) : vehicle.call(gate.method)
      events.push({ type: 'call', gate, frames })
    }
    choices.push({ row: row.id, kind: gate.kind, mode: gate.mode, code: gate.code, from, to: state.vehicle.type.id })
    pushRow(row.z + config.track.rowSpacing)
  }

  return {
    rows,
    choices,
    next,

    update(dt) {
      const events = []
      drive(state, dt, config)
      for (let row = next(); row && state.distance >= row.z; row = next()) {
        pass(row, events)
        if (events.some((e) => e.type === 'fork')) break
      }
      return events
    },

    view: () => null,
  }
}
