import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio/sfx.js'
import { TILE_HEIGHT, WRONG_PENALTY, createEngine } from './engine.js'
import {
  DEFAULT_KEYMAP,
  DOUBLE_SHIFT,
  KEYMAPS,
  inputFromEvent,
  isModifierKey,
  labelInput,
} from './keys.js'
import { SHORTCUTS } from './shortcuts.js'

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
 * Shortcut Hero (CLion): prečice padaju odozgo kroz jednu kolonu, a igrač
 * pritiska prečicu u trenutku kada pređe preko linije pogotka.
 */
export default function ShortcutHero({ session }) {
  const trackRef = useRef(null)
  const engineRef = useRef(null)
  const keymapRef = useRef(null)
  const [keymap, setKeymap] = useState(loadKeymap)
  const [view, setView] = useState({ zoneY: 0, zoneHeight: 0, tiles: [] })
  const [assist, setAssist] = useState(null) // poslednja izvršena akcija (Presentation Assistant)
  const [pressed, setPressed] = useState(null) // { id, keys, ok }
  const [flash, setFlash] = useState(null) // { id, tone }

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
    let frame
    let last = performance.now()
    let lastShift = 0
    let eventId = 0
    let pressedTimer

    const height = () => trackRef.current?.clientHeight ?? 0
    const running = () => session.getState().status === 'running'

    function apply(events) {
      if (events.length === 0) return
      const { addScore, setCombo, popup, setSummary } = session.getState()
      for (const event of events) {
        if (event.type === 'hit') {
          addScore(event.points, `${event.grade.label} +${event.points}`)
          setCombo(event.combo)
          sfx.play(event.grade.id === 'perfect' ? 'perfect' : 'score')
          setAssist({ id: event.tile.id, action: event.tile.shortcut.action, keys: event.tile.shortcut.keys })
          setFlash({ id: eventId++, tone: 'accent' })
        } else {
          setCombo(0)
          sfx.play('miss')
          setFlash({ id: eventId++, tone: 'danger' })
          if (event.type === 'wrong') addScore(-WRONG_PENALTY, `Pogrešna prečica −${WRONG_PENALTY}`)
          else popup(event.type === 'early' ? 'Prerano' : 'Promašaj', 'danger')
        }
      }
      setSummary(engine.summary())
    }

    function press(input) {
      const events = engine.press(input)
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
          press(DOUBLE_SHIFT)
        } else {
          lastShift = now
        }
        return
      }

      lastShift = 0
      press(inputFromEvent(event))
    }

    // Shift+F10 na Windows-u otvara kontekstni meni.
    const onContextMenu = (event) => {
      if (running()) event.preventDefault()
    }

    const loop = (now) => {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      if (running()) apply(engine.update(dt, height()))
      if (session.getState().status !== 'ended') setView(engine.snapshot())
      frame = requestAnimationFrame(loop)
    }

    // Prva pločica se postavlja odmah, da bi bila vidljiva i tokom odbrojavanja.
    engine.update(0, height())
    frame = requestAnimationFrame(loop)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('contextmenu', onContextMenu)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(pressedTimer)
      engineRef.current = null
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('contextmenu', onContextMenu)
    }
  }, [session])

  return (
    <div className="flex h-full flex-col">
      <div ref={trackRef} className="relative min-h-0 flex-1 overflow-hidden">
        <Column />
        <HitZone y={view.zoneY} height={view.zoneHeight} flash={flash} />
        {view.tiles.map((tile) => (
          <Tile key={tile.id} tile={tile} />
        ))}
      </div>

      <StatusBar assist={assist} pressed={pressed} keymap={keymap} onKeymapChange={setKeymap} />
    </div>
  )
}

/** Staza kojom padaju prečice, centrirana. */
function Column() {
  return (
    <div className="pointer-events-none absolute inset-y-0 left-1/2 w-full max-w-xl -translate-x-1/2 border-x border-line/60 bg-ink/30" />
  )
}

function HitZone({ y, height, flash }) {
  if (height <= 0) return null
  return (
    <div
      className="pointer-events-none absolute inset-x-0"
      style={{ top: Math.round(y - height / 2), height: Math.round(height) }}
    >
      <div className="absolute inset-0 border-y border-accent/30 bg-accent/5" />
      <div className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-accent/70" />
      {flash && (
        <div
          key={flash.id}
          className={`absolute inset-0 animate-zone-flash ${flash.tone === 'danger' ? 'bg-danger/40' : 'bg-accent/40'}`}
        />
      )}
    </div>
  )
}

const GRADE_LABEL = { perfect: 'Perfect', great: 'Great', good: 'Good' }

const CAP_TONE = {
  pending: 'border-line bg-raised text-fg',
  active: 'border-accent bg-raised text-fg glow-accent',
  hit: 'border-accent bg-raised text-accent',
  missed: 'border-danger bg-danger/15 text-danger',
}
const NAME_TONE = {
  pending: 'text-fg',
  active: 'text-fg',
  hit: 'text-accent',
  missed: 'text-danger',
}

/** Jedna prečica: ikonice tastera i naziv akcije, bez okvira oko njih. */
function Tile({ tile }) {
  const tone = tile.state === 'pending' && tile.inZone ? 'active' : tile.state

  let motion = tile.shakes > 0 ? 'animate-shake' : ''
  if (tile.state === 'hit') motion = 'animate-card-hit'

  return (
    <div
      className="absolute inset-x-0 top-0 flex items-center justify-center"
      style={{
        height: TILE_HEIGHT,
        transform: `translateY(${Math.round(tile.y - TILE_HEIGHT / 2)}px)`,
      }}
    >
      <div key={tile.shakes} className={`relative flex flex-col items-center gap-2.5 ${motion}`}>
        {tile.state === 'hit' && (
          <span className="absolute -top-6 font-mono text-xs font-bold text-accent">
            {GRADE_LABEL[tile.grade]}
          </span>
        )}
        <div className="flex gap-1.5">
          {tile.keys.map((key, index) => (
            <KeyCap key={index} tone={tone}>
              {key}
            </KeyCap>
          ))}
        </div>
        <span className={`text-center text-[15px] leading-tight font-semibold ${NAME_TONE[tone]}`}>
          {tile.action}
        </span>
      </div>
    </div>
  )
}

function KeyCap({ tone, children }) {
  return (
    <span
      className={`grid h-12 min-w-12 place-items-center rounded-lg border border-b-[3px] px-3 font-mono text-lg leading-none font-semibold transition-colors duration-100 ${CAP_TONE[tone]}`}
    >
      {children}
    </span>
  )
}

function StatusBar({ assist, pressed, keymap, onKeymapChange }) {
  return (
    <div className="flex h-12 shrink-0 items-center justify-between gap-4 border-t border-line px-5 font-mono text-xs text-fg-muted">
      <span className="flex min-w-0 items-center gap-2">
        {assist ? (
          <span key={assist.id} className="flex animate-pop-in items-center gap-2">
            <span className="text-accent">✓</span>
            <span className="text-fg">{assist.action}</span>
            <span className="text-accent">{assist.keys.join(' ')}</span>
          </span>
        ) : (
          <span className="text-fg-unused">CLion · Shortcut Hero</span>
        )}
      </span>

      <span className="flex items-center gap-4">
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
          <span className="text-fg-unused">pritisni prečicu…</span>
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
          onClick={() => onChange(id)}
          className={`rounded-md px-2.5 py-1 transition-colors duration-150 ${value === id ? 'bg-raised text-fg' : 'text-fg-muted hover:text-fg'}`}
        >
          {keymap.name}
        </button>
      ))}
    </span>
  )
}
