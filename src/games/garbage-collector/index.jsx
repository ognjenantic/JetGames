import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio/sfx.js'
import { EVENTS, POWERS, POWER_TIME, START_LIVES, comboMultiplier, createEngine, createWorld } from './engine.js'
import { createRenderer, readTheme } from './render.js'
import { HeartIcon } from '../../ui/icons.jsx'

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
// Nasumični događaji koji prete igraču: najava je crvena.
const DANGER_EVENTS = new Set(['divers', 'storm'])

/*
 * Garbage Collector (IntelliJ IDEA): Space Invaders na heap-u. Formacija
 * objekata (memorijski čipovi, šolje Java kafe, RAM moduli koji cure) maršira ka dnu, a kolektor ih
 * čisti hicima. Izuzeci padaju odozgo, bunkeri su blokovi memorije, a
 * System.gc() tanjir daje Parallel GC (dupli hitac). Iz objekata ispadaju
 * power-upi (kapsule), a na ~10 s se desi nasumičan događaj (ronioci, oluja
 * izuzetaka, zlatni objekti...). Ako formacija stigne do crvene linije, heap
 * je pun: OutOfMemoryError.
 */
export default function GarbageCollector({ session, product }) {
  const boxRef = useRef(null)
  const canvasRef = useRef(null)
  const [hud, setHud] = useState({ lives: START_LIVES, wave: 1, heap: 1, shield: false, powers: [] })

  useEffect(() => {
    // Uspravna tabla (telefon) dobija uži i viši svet sa manje kolona, da objekti ne budu sitni.
    const rect = boxRef.current.getBoundingClientRect()
    const world = createWorld(rect.width, rect.height)
    const engine = createEngine(world)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const renderer = createRenderer(canvasRef.current, readTheme(boxRef.current, product), { reducedMotion, world })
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
      const { addScore, setCombo, popup, announce, setSummary } = session.getState()
      const at = (x, y) => renderer.clientPoint(x, y)
      // Chain: +0.5 na svakih 5 pogodaka zaredom (do x3), promašaj ga prekida.
      const chain = (combo) => {
        const multiplier = comboMultiplier(combo)
        setCombo(combo, { multiplier, progress: multiplier >= 3 ? 1 : (combo % 5) / 5 })
        if (combo > 0 && multiplier > comboMultiplier(combo - 1)) popup(`Chain x${multiplier}`, 'accent', { points: 100 })
      }
      let changed = false
      for (const event of events) {
        switch (event.type) {
          case 'shoot':
            sfx.play('shoot')
            break
          case 'march':
            sfx.play('march', { step: event.step })
            break
          case 'kill':
            addScore(event.points, event.gold ? `HotSpot +${event.points}` : undefined, { at: at(event.x, event.y - 30) })
            chain(event.combo)
            renderer.kill(event.x, event.y, event.kind)
            if (event.gold) renderer.explode(event.x, event.y, renderer.goldColor(), { count: 20, power: 1.2 })
            renderer.floatText(
              event.x,
              event.y,
              `+${event.points}`,
              event.gold ? renderer.goldColor() : renderer.kindColor(event.kind),
              event.gold || event.dive ? 19 : 15,
            )
            // Novi Chain množilac javlja okvir igre; HotSpot ima i ton u tonalitetu muzike.
            sfx.play('explode', { big: event.gold })
            if (event.gold) sfx.play('perfect', { step: event.combo })
            changed = true
            break
          case 'crash':
            renderer.kill(event.x, event.y, event.kind)
            break
          case 'drop':
            sfx.play('pickup')
            break
          case 'power': {
            const color = renderer.powerColor(event.kind)
            if (event.kind !== 'fullgc') popup(POWERS[event.kind].label)
            renderer.explode(event.x, event.y - 10, color, { count: 16, power: 0.8 })
            renderer.floatText(event.x, event.y - 40, POWERS[event.kind].label, color, 16)
            sfx.play('powerup')
            changed = true
            break
          }
          case 'power-end':
            if (event.kind in POWER_TIME) sfx.play('powerdown')
            break
          case 'shield-break':
            popup('SoftReference očišćen')
            renderer.explode(event.x, event.y, renderer.powerColor('shield'), { count: 24, power: 1.2 })
            renderer.shake(8)
            sfx.play('shield')
            break
          case 'fullgc':
            addScore(event.points, `Full GC +${event.points}`)
            renderer.shockwave(world.width / 2, world.playerY)
            renderer.shake(14)
            for (const kill of event.kills) renderer.kill(kill.x, kill.y, kill.kind)
            sfx.play('fullgc')
            changed = true
            break
          case 'event':
            // Najava ide u dok na vrhu table (ne preko polja); opasni događaji su crveni.
            announce(EVENTS[event.id].title, EVENTS[event.id].sub, DANGER_EVENTS.has(event.id) ? 'danger' : 'accent', {
              sound: false,
            })
            sfx.play('alarm')
            break
          case 'damage':
            renderer.dust(event.x, event.y, renderer.kindColor(event.kind))
            sfx.play('crumble')
            break
          case 'catch':
            addScore(event.points)
            renderer.explode(event.x, event.y, '#ffffff', { count: 10, power: 0.6 })
            renderer.floatText(event.x, event.y, 'catch', undefined, 13)
            sfx.play('catch')
            changed = true
            break
          case 'erode':
            renderer.dust(event.x, event.y, renderer.bunkerColor(), event.up)
            sfx.play('crumble')
            break
          case 'miss':
            chain(0)
            break
          case 'ufo-spawn':
            sfx.play('ufo')
            break
          case 'ufo':
            addScore(event.points, `System.gc() +${event.points}`, { at: at(event.x, event.y + 50) })
            renderer.explode(event.x, event.y, ['#ffffff', renderer.kindColor('chip'), renderer.kindColor('dimm')], {
              count: 30,
              power: 1.3,
            })
            renderer.floatText(event.x, event.y + 26, `+${event.points}`, undefined, 18)
            sfx.play('bigkill')
            changed = true
            break
          case 'hit':
            // Udarac košta samo život (i chain), skor ne ide unazad, kao u arkadi.
            popup('−1', 'danger', { icon: 'heart', points: 100, at: at(event.x, event.y - 40) })
            session.getState().fx('shake', { tone: 'danger', strength: 9 })
            chain(0)
            renderer.playerHit(event.x, event.y)
            renderer.shake(16)
            sfx.play('hurt')
            changed = true
            break
          case 'die':
            popup(DEATH_TEXT[event.cause], 'danger')
            renderer.shake(20)
            if (event.cause === 'oom') sfx.play('crash')
            deathTimer = setTimeout(() => session.getState().end('failed', engine.summary()), DEATH_DELAY)
            changed = true
            break
          case 'wave': {
            addScore(event.bonus)
            // Očišćen talas vraća tajmer na puno: novi talas je niži i brži.
            const gained = session.getState().resetTime()
            announce(`Wave ${event.wave} očišćen`, `Heap je prazan · +${event.bonus}${gained ? ' · vreme ↺' : ''}`)
            sfx.play('complete')
            changed = true
            break
          }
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
    const onBlur = () => {
      engine.setKeys({ left: false, right: false, fire: false })
      engine.setTarget(null)
    }

    // Telefon: prst na tabli vodi kolektor (ide ka x prsta) i drži rafal dok je prst dole.
    const box = boxRef.current
    let finger = null
    const onPointerDown = (event) => {
      if (event.pointerType === 'mouse') return
      finger = event.pointerId
      box.setPointerCapture?.(event.pointerId)
      engine.setTarget(renderer.worldX(event.clientX))
      engine.setKeys({ fire: true })
    }
    const onPointerMove = (event) => {
      if (event.pointerId === finger) engine.setTarget(renderer.worldX(event.clientX))
    }
    const onPointerUp = (event) => {
      if (event.pointerId !== finger) return
      finger = null
      engine.setTarget(null)
      engine.setKeys({ fire: false })
    }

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
    box.addEventListener('pointerdown', onPointerDown)
    box.addEventListener('pointermove', onPointerMove)
    box.addEventListener('pointerup', onPointerUp)
    box.addEventListener('pointercancel', onPointerUp)
    return () => {
      box.removeEventListener('pointerdown', onPointerDown)
      box.removeEventListener('pointermove', onPointerMove)
      box.removeEventListener('pointerup', onPointerUp)
      box.removeEventListener('pointercancel', onPointerUp)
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
      <div ref={boxRef} className="relative min-h-0 flex-1 touch-none overflow-hidden select-none">
        <canvas ref={canvasRef} className="absolute inset-0" />
      </div>
      <StatusBar hud={hud} />
    </div>
  )
}

/** Statusna traka kao u IDE-u: životi, indikator memorije i aktivni GC. */
function StatusBar({ hud }) {
  return (
    <div className="flex h-10 shrink-0 items-center justify-between gap-6 border-t border-line px-3 md:h-12 short:h-8 md:px-5 font-mono text-xs text-fg-muted">
      <span className="flex items-center gap-2">
        {Array.from({ length: START_LIVES }, (_, i) => (
          <HeartIcon
            key={i}
            className={`h-3.5 w-auto transition-[color,opacity] duration-300 ${i < hud.lives ? 'text-danger' : 'text-fg-unused opacity-40'}`}
          />
        ))}
      </span>

      <HeapMeter value={hud.heap} />

      <span className="flex shrink-0 items-center gap-3">
        {hud.shield && (
          <span className="animate-pop-in rounded-md border border-accent/60 px-2 py-0.5 text-accent">
            SoftReference
          </span>
        )}
        {hud.powers.map((p) => (
          <span
            key={p.kind}
            className="hidden animate-pop-in items-center gap-1.5 rounded-md border border-accent/60 px-2 py-0.5 text-accent sm:flex"
          >
            {POWERS[p.kind].label}
            <span className="text-fg-muted">{p.left}s</span>
          </span>
        ))}
        <span>
          wave <span className="text-fg">{hud.wave}</span>
        </span>
        <span className="hidden rounded-md border border-line px-2 py-0.5 md:inline">G1 GC</span>
      </span>
    </div>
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
