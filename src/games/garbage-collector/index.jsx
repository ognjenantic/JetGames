import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio/sfx.js'
import { HIT_PENALTY, START_LIVES, createEngine } from './engine.js'
import { createRenderer, readTheme } from './render.js'

const KEYS = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'fire',
  ArrowUp: 'fire',
  KeyW: 'fire',
}
const DEATH_DELAY = 1200 // ms: igrač vidi eksploziju pre ekrana sa rezultatom
const DEATH_TEXT = { oom: 'OutOfMemoryError', lives: 'Kolektor je uništen' }
const HEAP_MB = 512

/*
 * Garbage Collector (IntelliJ IDEA): Space Invaders na heap-u. Formacija
 * objekata (memorijski čipovi, šolje Java kafe, RAM moduli koji cure) maršira ka dnu, a kolektor ih
 * čisti hicima. Izuzeci padaju odozgo, bunkeri su blokovi memorije, a
 * System.gc() tanjir daje Parallel GC (dupli hitac). Ako formacija stigne do
 * crvene linije, heap je pun: OutOfMemoryError.
 */
export default function GarbageCollector({ session, product }) {
  const boxRef = useRef(null)
  const canvasRef = useRef(null)
  const [hud, setHud] = useState({ lives: START_LIVES, wave: 1, heap: 1, power: false })

  useEffect(() => {
    const engine = createEngine()
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const renderer = createRenderer(canvasRef.current, readTheme(boxRef.current, product), { reducedMotion })
    let frame
    let last = performance.now()
    let deathTimer
    let lastHud = ''

    const running = () => session.getState().status === 'running'

    const observer = new ResizeObserver(([entry]) => {
      renderer.resize(entry.contentRect.width, entry.contentRect.height)
    })
    observer.observe(boxRef.current)

    function apply(events) {
      if (events.length === 0) return
      const { addScore, setCombo, popup, setSummary } = session.getState()
      let changed = false
      for (const event of events) {
        switch (event.type) {
          case 'shoot':
            sfx.play('shoot')
            break
          case 'march':
            sfx.play(`march${event.step}`)
            break
          case 'kill':
            addScore(event.points)
            setCombo(event.combo)
            renderer.kill(event.x, event.y, event.kind)
            renderer.floatText(event.x, event.y, `+${event.points}`, renderer.kindColor(event.kind))
            sfx.play(event.combo > 0 && event.combo % 5 === 0 ? 'perfect' : 'explode')
            changed = true
            break
          case 'damage':
            renderer.dust(event.x, event.y, renderer.kindColor(event.kind))
            sfx.play('tick')
            break
          case 'catch':
            addScore(event.points)
            renderer.explode(event.x, event.y, '#ffffff', { count: 10, power: 0.6 })
            renderer.floatText(event.x, event.y, 'catch', undefined, 13)
            sfx.play('perfect')
            changed = true
            break
          case 'erode':
            renderer.dust(event.x, event.y, renderer.bunkerColor(), event.up)
            break
          case 'miss':
            setCombo(0)
            break
          case 'ufo-spawn':
            sfx.play('countdown')
            break
          case 'ufo':
            addScore(event.points, `System.gc() +${event.points}`)
            popup('Parallel GC ×2')
            renderer.explode(event.x, event.y, ['#ffffff', renderer.kindColor('chip'), renderer.kindColor('dimm')], {
              count: 30,
              power: 1.3,
            })
            renderer.floatText(event.x, event.y + 26, `+${event.points}`, undefined, 18)
            sfx.play('win')
            changed = true
            break
          case 'hit':
            addScore(-HIT_PENALTY, `−${HIT_PENALTY}`)
            setCombo(0)
            renderer.playerHit(event.x, event.y)
            renderer.shake(16)
            sfx.play('miss')
            changed = true
            break
          case 'die':
            popup(DEATH_TEXT[event.cause], 'danger')
            renderer.shake(20)
            if (event.cause === 'oom') sfx.play('miss')
            deathTimer = setTimeout(() => session.getState().end('failed', engine.summary()), DEATH_DELAY)
            changed = true
            break
          case 'wave':
            addScore(event.bonus, `Heap očišćen +${event.bonus}`)
            sfx.play('win')
            changed = true
            break
          default:
            break
        }
      }
      if (changed) setSummary(engine.summary())
      const next = engine.hud()
      const key = JSON.stringify(next)
      if (key !== lastHud) {
        lastHud = key
        setHud(next)
      }
    }

    function onKey(down) {
      return (event) => {
        const action = KEYS[event.code]
        if (!action) return
        event.preventDefault() // Space i strelice ne smeju da skroluju stranicu ni da "kliknu" dugme
        engine.setKeys({ [action]: down })
      }
    }
    const onKeyDown = onKey(true)
    const onKeyUp = onKey(false)
    const onBlur = () => engine.setKeys({ left: false, right: false, fire: false })

    const loop = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      if (running()) apply(engine.update(dt))
      if (session.getState().status !== 'ended') renderer.draw(engine.view(), dt)
      frame = requestAnimationFrame(loop)
    }

    frame = requestAnimationFrame(loop)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(deathTimer)
      observer.disconnect()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [session, product])

  return (
    <div className="flex h-full flex-col">
      <div ref={boxRef} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0" />
      </div>
      <StatusBar hud={hud} />
    </div>
  )
}

/** Statusna traka kao u IDE-u: životi, indikator memorije i aktivni GC. */
function StatusBar({ hud }) {
  return (
    <div className="flex h-10 shrink-0 items-center justify-between gap-6 border-t border-line px-3 md:h-12 md:px-5 font-mono text-xs text-fg-muted">
      <span className="flex items-center gap-2">
        {Array.from({ length: START_LIVES }, (_, i) => (
          <ShipIcon key={i} lost={i >= hud.lives} />
        ))}
      </span>

      <HeapMeter value={hud.heap} />

      <span className="flex shrink-0 items-center gap-3">
        {hud.power && (
          <span className="animate-pop-in rounded-md border border-accent/60 px-2 py-0.5 text-accent">
            Parallel GC ×2
          </span>
        )}
        <span>
          wave <span className="text-fg">{hud.wave}</span>
        </span>
        <span className="hidden rounded-md border border-line px-2 py-0.5 md:inline">G1 GC</span>
      </span>
    </div>
  )
}

const SHIP_SHAPE = 'polygon(50% 0, 62% 38%, 100% 72%, 100% 100%, 0 100%, 0 72%, 38% 38%)'

function ShipIcon({ lost }) {
  return (
    <span
      className={`h-3.5 w-5 transition-opacity duration-300 ${lost ? 'bg-fg-unused opacity-30' : 'bg-accent-gradient'}`}
      style={{ clipPath: SHIP_SHAPE }}
    />
  )
}

/** Kao Memory Indicator u IntelliJ-u: popunjenost heap-a raste sa brojem živih objekata. */
function HeapMeter({ value }) {
  const used = Math.round(48 + value * 360)
  return (
    <span className="relative flex h-6 w-36 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line md:w-52">
      <span
        className="absolute inset-y-0 left-0 bg-accent/20 transition-[width] duration-500 ease-out-soft"
        style={{ width: `${(used / HEAP_MB) * 100}%` }}
      />
      <span className="relative">
        <span className="text-fg">{used}</span> of {HEAP_MB}M
      </span>
    </span>
  )
}
