import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio/sfx.js'
import { COMBO_STEP, WRONG_PENALTY, comboMultiplier, createEngine } from './engine.js'
import {
  DEFAULT_KEYMAP,
  DOUBLE_SHIFT,
  KEYMAPS,
  inputFromEvent,
  isModifierKey,
  labelInput,
} from './keys.js'
import { createRenderer, readTheme } from './render.js'
import { SHORTCUTS } from './shortcuts.js'

const STREAK_MILESTONE = 25 // svakih 25 pogodaka zaredom ide velika najava
const BROKEN_STREAK = 10 // od ovoliko se prekinut niz posebno javlja

const DOUBLE_SHIFT_GAP = 400 // ms između dva Shift-a
const PRESSED_VISIBLE = 900 // ms koliko se prikazuje poslednji pritisak
const KEYMAP_STORAGE_KEY = 'jetbrains.shortcut-hero.keymap'

function loadKeymap() {
  try {
    const saved = localStorage.getItem(KEYMAP_STORAGE_KEY)
    return KEYMAPS[saved] ? saved : DEFAULT_KEYMAP
  } catch {
    return DEFAULT_KEYMAP
  }
}

/*
 * Shortcut Hero (CLion): prečice kao 3D tasteri dolaze niz stazu u perspektivi,
 * a igrač pritiska prečicu u trenutku kada pređu preko linije pogotka.
 * Logika je u engine.js, crtanje u render.js.
 */
export default function ShortcutHero({ session, product }) {
  const boxRef = useRef(null)
  const canvasRef = useRef(null)
  const engineRef = useRef(null)
  const keymapRef = useRef(null)
  const [keymap, setKeymap] = useState(loadKeymap)
  const [assist, setAssist] = useState(null) // poslednja izvršena akcija (Presentation Assistant)
  const [pressed, setPressed] = useState(null) // { id, keys, ok }

  useEffect(() => {
    keymapRef.current = keymap
    engineRef.current?.setShortcuts(SHORTCUTS[keymap])
    try {
      localStorage.setItem(KEYMAP_STORAGE_KEY, keymap)
    } catch {
      // Bez localStorage-a izbor važi samo za ovu partiju.
    }
  }, [keymap])

  useEffect(() => {
    const engine = createEngine(SHORTCUTS[keymapRef.current])
    engineRef.current = engine
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const renderer = createRenderer(canvasRef.current, readTheme(boxRef.current, product), { reducedMotion })
    let frame
    let last = performance.now()
    let lastShift = 0
    // Pritisak između dva frejma: engine je u trenutku `last`, a taster je pritisnut kasnije.
    const lateness = (event) => Math.min(0.05, Math.max(0, (event.timeStamp - last) / 1000))
    let eventId = 0
    let pressedTimer

    const running = () => session.getState().status === 'running'

    const observer = new ResizeObserver(([entry]) => {
      renderer.resize(entry.contentRect.width, entry.contentRect.height)
    })
    observer.observe(boxRef.current)

    // Poeni iskaču iznad linije pogotka (76% visine staze), kao u ritam igrama.
    const laneAt = () => {
      const rect = boxRef.current.getBoundingClientRect()
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height * 0.56 }
    }

    function apply(events) {
      if (events.length === 0) return
      const { addScore, setCombo, popup, announce, setSummary } = session.getState()
      for (const event of events) {
        if (event.type === 'hit') {
          const { combo } = event
          const applied = comboMultiplier(combo - 1) // množilac kojim je pogodak bodovan
          const multiplier = comboMultiplier(combo)
          // Ocenu (PERFECT/GREAT/GOOD) crta staza; ovde iskaču poeni u stilu te ocene.
          addScore(event.points, `+${event.points}`, {
            at: laneAt(),
            variant: `grade-${event.grade.id}`,
            sub: applied > 1 ? `x${applied}` : null,
          })
          setCombo(combo, { multiplier, progress: multiplier >= 3 ? 1 : (combo % COMBO_STEP) / COMBO_STEP })
          // Streak: okrugli nizovi su velika najava, a novi množilac manja.
          if (combo % STREAK_MILESTONE === 0) announce(`${combo} zaredom`, `Note streak · x${multiplier}`)
          else if (multiplier > applied) announce(`x${multiplier}`, 'Multiplikator')
          // Ocena bira zvuk, a niz ga penje po lestvici trake koja svira.
          sfx.play(event.grade.id, { step: combo })
          renderer.hit(event.grade.id)
          setAssist({ id: event.tile.id, action: event.tile.shortcut.action, keys: event.tile.shortcut.keys })
        } else if (event.type === 'early') {
          sfx.play('tick')
          renderer.early()
        } else {
          const lost = session.getState().combo
          setCombo(0, { multiplier: 1, progress: 0 })
          sfx.play(event.type === 'wrong' ? 'error' : 'miss')
          if (event.type === 'wrong') {
            addScore(-WRONG_PENALTY, `Pogrešna prečica −${WRONG_PENALTY}`, { at: laneAt() })
            renderer.fail()
          } else {
            renderer.fail('MISS')
          }
          if (lost >= BROKEN_STREAK) popup(`Streak ${lost} prekinut`, 'danger', { variant: 'grade-good' })
        }
      }
      setSummary(engine.summary())
    }

    function press(input, late) {
      const events = engine.press(input, late)
      apply(events)
      clearTimeout(pressedTimer)
      const ok = events.some((event) => event.type === 'hit')
      setPressed({ id: eventId++, keys: labelInput(input, keymapRef.current), ok })
      pressedTimer = setTimeout(() => setPressed(null), PRESSED_VISIBLE)
    }

    function onKeyDown(event) {
      if (!running()) return
      // Za vreme igre nijedan taster ne sme da okine akciju browsera (print, bookmark...).
      event.preventDefault()
      if (event.repeat) return

      if (isModifierKey(event.key)) {
        const onlyShift = event.key === 'Shift' && !event.ctrlKey && !event.altKey && !event.metaKey
        if (!onlyShift) return
        const now = performance.now()
        if (now - lastShift < DOUBLE_SHIFT_GAP) {
          lastShift = 0
          press(DOUBLE_SHIFT, lateness(event))
        } else {
          lastShift = now
        }
        return
      }

      lastShift = 0
      press(inputFromEvent(event), lateness(event))
    }

    // Shift+F10 na Windows-u otvara kontekstni meni.
    const onContextMenu = (event) => {
      if (running()) event.preventDefault()
    }

    const loop = (now) => {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      if (running()) apply(engine.update(dt))
      if (session.getState().status !== 'ended') renderer.draw(engine.view(), dt)
      frame = requestAnimationFrame(loop)
    }

    frame = requestAnimationFrame(loop)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('contextmenu', onContextMenu)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(pressedTimer)
      observer.disconnect()
      engineRef.current = null
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('contextmenu', onContextMenu)
    }
  }, [session, product])

  return (
    <div className="flex h-full flex-col">
      <div ref={boxRef} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0" />
      </div>

      <StatusBar assist={assist} pressed={pressed} keymap={keymap} onKeymapChange={setKeymap} />
    </div>
  )
}

function StatusBar({ assist, pressed, keymap, onKeymapChange }) {
  return (
    <div className="flex h-10 shrink-0 items-center justify-between gap-4 border-t border-line px-3 md:h-12 md:px-5 font-mono text-xs text-fg-muted">
      <span className="flex min-w-0 items-center gap-2">
        {assist ? (
          <span key={assist.id} className="flex min-w-0 animate-pop-in items-center gap-2">
            <span className="text-accent">✓</span>
            <span className="truncate text-fg">{assist.action}</span>
            <span className="shrink-0 text-accent">{assist.keys.join(' ')}</span>
          </span>
        ) : (
          <span className="truncate text-fg-unused">CLion · Shortcut Hero</span>
        )}
      </span>

      <span className="flex shrink-0 items-center gap-3 md:gap-4">
        {pressed ? (
          <span key={pressed.id} className="flex animate-pop-in items-center gap-1">
            {pressed.keys.map((key, index) => (
              <span
                key={index}
                className={`rounded-md border px-1.5 py-0.5 ${pressed.ok ? 'border-accent text-accent' : 'border-danger text-danger'}`}
              >
                {key}
              </span>
            ))}
          </span>
        ) : (
          <span className="hidden text-fg-unused md:inline">pritisni prečicu…</span>
        )}
        <KeymapSwitch value={keymap} onChange={onKeymapChange} />
      </span>
    </div>
  )
}

function KeymapSwitch({ value, onChange }) {
  return (
    <span className="flex rounded-lg border border-line p-0.5">
      {Object.entries(KEYMAPS).map(([id, keymap]) => (
        <button
          key={id}
          type="button"
          // Bez fokusa: Space/Enter za vreme igre ne smeju da prebace keymap.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (value !== id) sfx.play('tab')
            onChange(id)
          }}
          className={`rounded-md px-2.5 py-1 transition-colors duration-150 ${value === id ? 'bg-raised text-fg' : 'text-fg-muted hover:text-fg'}`}
        >
          {keymap.name}
        </button>
      ))}
    </span>
  )
}
