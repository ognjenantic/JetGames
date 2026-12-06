import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio/sfx.js'
import { useGraphicsStore } from '../../features/graphics/store.js'
import { CONFIG } from './config.js'
import { createRenderer, readTheme } from './render/renderer.js'
import { CODE_COLORS } from './render/syntax.js'
import { attachInput } from './run/input.js'
import { createRunController } from './run/runController.js'
import { buildMultiplier, clearPoints, createLedger, dodgePoints, inheritPoints, pickupPoints, smashPoints } from './scoring/score.js'
import { pickupColor } from './render/finalArt.js'
import CodePanel from './ui/CodePanel.jsx'
import { describeChange } from './vehicles/codegen.js'
import { csName } from './vehicles/methods.js'
import { ROOT, createVehicle } from './vehicles/registry.js'

const FINISH_DELAY = 1100 // ms: kratak prikaz ishoda staze pre ekrana sa rezultatom

/*
 * Inheritance Run (Rider): vozilo samo juri napred, a igrač skretanjem bira trake.
 * Prvo do 3 reda kapija: odluke u C# kodu koje grade klasu vozila (nasleđivanje, a
 * slobodne trake su pozivi metoda). Zatim staza sa zidovima kocki (C# izuzeci) koji
 * imaju rupe: izbegavanje gradi combo, udarac odnosi HP (iz Durability-ja), a pickup-ovi
 * u rupama leče ili daju štit. Cilj na kraju staze.
 *
 * Prava hijerarhija klasa (vehicles/) i code panel sa C# prikazom klase, okvirima
 * poziva i statistikama.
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
    let multiplier = 1 // build množilac staze, po nivou klase
    let frame
    let last = performance.now()
    let finishTimer
    let smashed = 0 // probijene kocke (za zvuk)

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
      const overCar = (height = 1.3) => {
        const view = run.view()
        return renderer.clientPoint(view.x, 0, view.y + height)
      }
      // Svaki poen ide kroz knjigu (pregled na rezultatu), pa u skor sesije (oznaka u igri).
      const award = (category, points, sub, at = overCar()) => addScore(ledger.add(category, points), `+${points}`, { at, sub })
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
            multiplier = buildMultiplier(event.tier, S)
            // Build množilac (dublja klasa) množi sve poene staze.
            award('inherit', inheritPoints(event.tier, S), `class ${event.to} : ${event.from} · staza x${multiplier}`)
            ledger.setMultiplier(multiplier)
            renderer.evolve(run.view())
            sfx.play('evolve', { tier: event.tier })
            refreshPanel()
            break
          }
          case 'call': {
            const { gate, frames } = event
            // Lanac izvršenih implementacija, npr. "RaceCar.SpeedUp → SportsCar.SpeedUp → Vehicle.SpeedUp".
            const chain = frames.map((f) => `${f.type}.${csName(f.method)}`).join(' → ')
            award('methods', S.call, chain)
            renderer.call(run.view())
            sfx.play('call', { frames: frames.length })
            refreshPanel({ code: gate.code, frames })
            break
          }
          case 'course': {
            // HP staze je virtual svojstvo Durability (override-i klasa ga menjaju), code panel pokazuje čitanje.
            announce('RUN', `izbegavaj izuzetke · HP ${event.hp}`)
            fx('edge')
            sfx.play('course')
            setCombo(0, { multiplier: 1, progress: 0 })
            refreshPanel({ code: 'vehicle.Durability', frames: event.frames })
            break
          }
          case 'dodge': {
            const points = dodgePoints(event.multiplier, multiplier, S)
            award('dodge', points, `clean ×${event.streak}`, overCar(0.35))
            const steps = CONFIG.final.course.streakStep
            setCombo(event.streak, {
              multiplier: event.multiplier,
              progress: event.multiplier >= CONFIG.final.course.streakMax ? 1 : (event.streak % steps) / steps,
            })
            if (event.up) announce(`x${event.multiplier}`, `${event.streak} čistih prolaza zaredom`)
            renderer.dodge(run.view(), event.up)
            sfx.play('dodge', { step: event.streak })
            break
          }
          case 'pickup': {
            const { pickup } = event
            award('final', pickupPoints(multiplier, S), `${pickup.code} · ${pickup.hint}`, overCar(0.35))
            renderer.pickup(run.view(), pickupColor(pickup))
            sfx.play(pickup.id === 'shield' ? 'shield' : 'pickup')
            break
          }
          case 'blocked':
            popup('catch', 'accent', {
              at: overCar(0.35),
              variant: 'terminal',
              sub: `${event.obstacle.type.id.replace(/Exception$/, '')} uhvaćen · try { }`,
            })
            renderer.pickup(run.view(), pickupColor({ id: 'shield' }))
            sfx.play('catch')
            break
          case 'smash': {
            smashed++
            // Oznaka na visini vozila, a ne iznad njega: iznad je sledeći zid, koji se baš tada bira.
            const name = event.obstacle.type.id.replace(/Exception$/, '')
            award('final', smashPoints(multiplier, S), `throw ${name} · −${event.damage} HP`, overCar(0.35))
            if (event.lost >= 3) popup(`Niz od ${event.lost} prekinut`, 'danger', { variant: 'terminal' })
            setCombo(0, { multiplier: 1, progress: 0 })
            renderer.smash(run.view(), event.obstacle)
            fx('shake', { tone: 'danger', strength: 3 + event.damage })
            sfx.play('smash', { step: smashed, damage: event.damage })
            break
          }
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
    <div className="flex h-10 shrink-0 items-center justify-between gap-4 border-t border-line px-3 font-mono text-xs text-fg-muted md:h-12 short:h-8 md:px-5">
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
