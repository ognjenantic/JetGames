import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio/sfx.js'
import { useGraphicsStore } from '../../features/graphics/store.js'
import { CONFIG } from './config.js'
import { createRenderer, readTheme } from './render/renderer.js'
import { CODE_COLORS } from './render/syntax.js'
import { attachInput } from './run/input.js'
import { createRunController } from './run/runController.js'
import {
  buildMultiplier,
  callPoints,
  clearPoints,
  createLedger,
  dodgePoints,
  inheritPoints,
  launchPoints,
} from './scoring/score.js'
import CodePanel from './ui/CodePanel.jsx'
import { describeChange } from './vehicles/codegen.js'
import { csName } from './vehicles/methods.js'
import { ROOT, createVehicle } from './vehicles/registry.js'

const FINISH_DELAY = 1100 // ms: kratak prikaz ishoda završne faze pre ekrana sa rezultatom
const MAX_TIER = 3

/*
 * Inheritance Run (Rider): vozilo samo juri napred kroz redove kapija, a igrač
 * skretanjem bira kapiju. Kapije su odluke u C# kodu koje grade klasu vozila
 * (nasleđivanje, pozivi metoda), a na kraju vozilo ide na rampu ili kroz prepreke.
 *
 * Prava hijerarhija klasa (vehicles/), redovi nasleđivanja koji nude samo izvedene
 * klase trenutne klase (+ `sealed`), redovi metoda (virtual, `override X()`, `base.X()`)
 * i code panel sa C# prikazom klase, okvirima poziva i statistikama. Posle poslednjeg reda
 * račvanje bira završnu fazu: LAUNCH (rampa, let, boost u vazduhu) ili OBSTACLES
 * (prepreke-izuzeci, HP iz Durability-ja).
 * Logika je u run/, kapije u gates/, crtanje u render/, skor u scoring/, sve balans
 * vrednosti u config.js. Kako se dodaje klasa vozila ili kapija: README.md.
 */
export default function InheritanceRun({ session, product }) {
  const boxRef = useRef(null)
  const canvasRef = useRef(null)
  const [lane, setLane] = useState(0)
  const [panel, setPanel] = useState(() => ({ stamp: 0, info: describeChange(null, createVehicle(ROOT, CONFIG)) }))
  const { info, stamp } = panel

  useEffect(() => {
    const run = createRunController(CONFIG)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const graphics = useGraphicsStore.getState()
    const renderer = createRenderer(canvasRef.current, readTheme(boxRef.current, product), {
      reducedMotion,
      lite: graphics.quality === 'lite',
    })
    // Prekidač "Efekti" (u dijalogu pauze) važi odmah, bez nove partije.
    const unsubscribe = useGraphicsStore.subscribe((state) => renderer.setLite(state.quality === 'lite'))
    const S = CONFIG.scoring
    const ledger = createLedger()
    let multiplier = 1 // build množilac završne faze, po nivou klase
    let frame
    let last = performance.now()
    let finishTimer
    let dodged = 0 // izbegnute prepreke zaredom (za zvuk)

    const running = () => session.getState().status === 'running'
    const refreshPanel = (call = null) =>
      setPanel((previous) => ({ stamp: previous.stamp + 1, info: describeChange(previous.info, run.vehicle(), call) }))

    const observer = new ResizeObserver(([entry]) => {
      renderer.resize(entry.contentRect.width, entry.contentRect.height)
    })
    observer.observe(boxRef.current)

    const summary = () => ({ ...run.summary(), score: ledger.breakdown() })

    function apply(events) {
      if (events.length === 0) return
      const { addScore, popup, setCombo, setSummary, end, announce, fx } = session.getState()
      const overCar = () => {
        const view = run.view()
        return renderer.clientPoint(view.x, 0, view.y + 1.3)
      }
      // Svaki poen ide kroz knjigu (pregled na rezultatu), pa u skor sesije (oznaka u igri).
      const award = (category, points, sub) => addScore(ledger.add(category, points), `+${points}`, { at: overCar(), sub })
      for (const event of events) {
        switch (event.type) {
          case 'steer':
            if (!event.blocked) sfx.play('lane', { dir: event.lane })
            setLane(event.lane)
            break
          case 'gate':
            renderer.gate(event)
            sfx.play('gate')
            break
          case 'evolve': {
            award('inherit', inheritPoints(event.tier, S), `class ${event.to} : ${event.from}`)
            multiplier = buildMultiplier(event.tier, S)
            ledger.setMultiplier(multiplier)
            setCombo(event.tier, { multiplier, progress: event.tier / MAX_TIER })
            renderer.evolve(run.view())
            sfx.play('evolve', { tier: event.tier })
            refreshPanel()
            break
          }
          case 'seal':
            award('sealed', S.sealed, `sealed class ${event.id}`)
            popup('sealed', 'accent', { variant: 'terminal', sub: 'nema daljeg nasleđivanja' })
            renderer.evolve(run.view(), { sealed: true })
            sfx.play('seal')
            refreshPanel()
            break
          case 'call': {
            const { gate, frames } = event
            // Lanac izvršenih implementacija, npr. "RaceCar.Turbo → Vehicle.Turbo".
            const chain = frames.map((f) => `${f.type}.${csName(f.method)}`).join(' → ')
            award('methods', callPoints(gate.mode, S), chain)
            renderer.call(run.view(), gate)
            sfx.play('call', { frames: frames.length, base: gate.mode === 'base' })
            refreshPanel({ code: gate.code, frames })
            break
          }
          case 'fork': {
            const launch = event.phase === 'launch'
            const prop = launch ? 'LaunchPower' : 'Durability'
            const matched = event.phase === event.recommended
            announce(launch ? 'LAUNCH' : 'OBSTACLES', launch ? 'Space / ↑ / tap u letu = boost' : 'izbegni izuzetke ← →')
            const value = `${prop} = ${(launch ? run.vehicle().launchPower : run.vehicle().durability).toFixed(1)}`
            if (matched) award('fit', S.fit, `dobar izbor · ${value}`)
            else popup('protiv statistika', 'danger', { at: overCar(), variant: 'terminal', sub: value })
            sfx.play('fork')
            refreshPanel({ code: `vehicle.${prop}`, frames: event.frames })
            break
          }
          case 'takeoff':
            renderer.takeoff(run.view())
            fx('edge')
            sfx.play('takeoff')
            break
          case 'boost':
            renderer.boost(run.view())
            sfx.play('boost', { left: event.left })
            break
          case 'marker':
            if (event.meters % 50 === 0) popup(`${event.meters} m`, 'accent', { at: overCar(), variant: 'terminal' })
            sfx.play('marker', { step: event.meters / 10 })
            break
          case 'land': {
            renderer.land(run.view())
            fx('shake', { strength: 6 })
            sfx.play('land')
            // Poeni odmah pri sletanju (daljina se meri do tačke sletanja), da ih ne pojede istek vremena.
            const points = launchPoints(event, multiplier, S)
            award('final', points, `${event.meters} m · visina ${event.height} m · x${multiplier}`)
            break
          }
          case 'dodge': {
            // Više prepreka istog reda daje jednu oznaku (inače bi se preklopile).
            const row = events.filter((e) => e.type === 'dodge' && e.obstacle.z === event.obstacle.z)
            if (row[0] !== event) break
            dodged++
            const names = row.map((e) => e.obstacle.type.id.replace(/Exception$/, '')).join(' | ')
            award('final', dodgePoints(row.length, multiplier, S), `catch (${names}Exception)`)
            sfx.play('dodge', { step: dodged })
            break
          }
          case 'hit':
            dodged = 0
            popup(`−${event.damage} HP`, 'danger', { at: overCar(), sub: `throw new ${event.obstacle.type.id}()` })
            renderer.hit(run.view())
            fx('shake', { tone: 'danger', strength: 7 })
            sfx.play('crash')
            break
          case 'wreck':
            announce('UNHANDLED', 'vozilo je uništeno', 'danger')
            renderer.wreck(run.view())
            sfx.play('explode', { big: true })
            break
          case 'course-clear': {
            award('final', clearPoints(event.hp, multiplier, S), `HP ${event.hp}/${event.maxHp} · x${multiplier}`)
            renderer.clear(run.view())
            break
          }
          case 'done':
            finishTimer = setTimeout(() => end(event.reason, summary()), FINISH_DELAY)
            break
          default:
            break
        }
      }
      setSummary(summary())
    }
    session.getState().setSummary(summary())

    const detach = attachInput(boxRef.current, {
      steer: (dir) => running() && apply(run.steer(dir)),
      action: () => running() && apply(run.action()),
      tapIsAction: () => run.tapIsAction(),
    })

    const loop = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      if (running()) apply(run.update(dt))
      if (session.getState().status !== 'ended') renderer.draw(run.view(), running() ? dt : 0)
      frame = requestAnimationFrame(loop)
    }

    frame = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(finishTimer)
      observer.disconnect()
      unsubscribe()
      detach()
    }
  }, [session, product])

  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1">
        <div ref={boxRef} className="relative min-w-0 flex-1 touch-none overflow-hidden select-none">
          <canvas ref={canvasRef} className="absolute inset-0" />
        </div>
        <CodePanel info={info} maxStats={CONFIG.maxStats} stamp={stamp} />
      </div>
      <StatusBar info={info} lane={lane} stamp={stamp} />
    </div>
  )
}

/**
 * Statusna traka: deklaracija trenutne klase i poslednji poziv (code panel je sakriven
 * ispod lg), pa traka vozila.
 */
function StatusBar({ info, lane, stamp }) {
  const parent = info.files.length > 1 ? info.files[info.files.length - 2].id : null
  return (
    <div className="flex h-10 shrink-0 items-center justify-between gap-4 border-t border-line px-3 font-mono text-xs text-fg-muted md:h-12 md:px-5">
      <span key={stamp} className="animate-pop-in truncate">
        <span style={{ color: CODE_COLORS.keyword }}>{info.sealed ? 'sealed class' : 'class'}</span>{' '}
        <span style={{ color: CODE_COLORS.type }}>{info.id}</span>
        {parent && (
          <>
            <span className="text-fg"> : </span>
            <span style={{ color: CODE_COLORS.type }}>{parent}</span>
          </>
        )}
        {info.call ? (
          <span className="hidden sm:inline">
            <span className="text-fg-unused">{'  // '}</span>
            <span style={{ color: CODE_COLORS.method }}>{info.call.code}</span>
            <span className="text-fg-unused">
              {' → '}
              {info.call.frames.map((f) => `${f.type}.${f.method}`).join(' → ')}
            </span>
          </span>
        ) : (
          <span className="hidden text-fg-unused sm:inline">
            {`  // Speed ${info.stats.speed} · Armor ${info.stats.armor}`}
          </span>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-1.5" aria-label={`Traka ${lane + 2} od 3`}>
        {CONFIG.lanes.map((l) => (
          <span
            key={l}
            className={`h-1.5 w-5 rounded-full transition-colors duration-150 ${l === lane ? 'bg-accent' : 'bg-line'}`}
          />
        ))}
      </span>
    </div>
  )
}
