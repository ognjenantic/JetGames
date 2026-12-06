import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio/sfx.js'
import { edgeAwayFrom } from '../../game-shell/dock.js'
import { attachSwipe } from '../../game-shell/swipe.js'
import { COLS, CONFLICT_PENALTY, ROWS, comboMultiplier, createEngine } from './engine.js'
import { createRenderer, readTheme } from './render.js'

const LENGTH_MILESTONE = 10 // svakih 10 polja dužine ide oznaka rasta
const MILESTONE_TIME = 8 // s: nov rekord dužine (svakih 10) produžava partiju
const DOCK_CHECK = 0.25 // s: koliko često dok najava proverava gde je glava

const KEY_DIRS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
}
const DEATH_DELAY = 900 // ms: igrač vidi sudar pre ekrana sa rezultatom
const DEATH_TEXT = { wall: 'Udario si u zid', tail: 'Ugrizao si svoj rep' }

/*
 * Python Snake (PyCharm): zmija u bojama Python-a jede pakete i puni
 * requirements.txt. Konflikt verzija skraćuje zmiju i oduzima poene,
 * a zid ili sopstveni rep završavaju partiju.
 */
export default function PythonSnake({ session }) {
  const boxRef = useRef(null)
  const canvasRef = useRef(null)
  const [requirements, setRequirements] = useState([]) // [{ name, version, count, at }]
  const [log, setLog] = useState(null) // poslednja pip poruka u statusnoj traci
  const [stats, setStats] = useState({ length: 4, conflicts: 0 })

  useEffect(() => {
    // Uspravna tabla (telefon): mreža se okreće (14 x 24), da polja ne budu sitna.
    const box = boxRef.current.getBoundingClientRect()
    const size = box.height > box.width * 1.15 ? { cols: ROWS, rows: COLS } : { cols: COLS, rows: ROWS }
    const engine = createEngine(size)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const canvas = canvasRef.current
    const renderer = createRenderer(canvas, readTheme(boxRef.current), { reducedMotion, ...size })
    let frame
    let last = performance.now()
    let deathTimer
    let logId = 0
    let lengthMilestone = LENGTH_MILESTONE - 1 // poslednja javljena dužina (početna se ne javlja)

    const running = () => session.getState().status === 'running'

    const observer = new ResizeObserver(([entry]) => {
      renderer.resize(entry.contentRect.width, entry.contentRect.height)
    })
    observer.observe(boxRef.current)

    function apply(events) {
      if (events.length === 0) return
      const { addScore, setCombo, popup, announce, setSummary } = session.getState()
      // Combo su paketi instalirani zaredom bez konflikta: +0.5 na svakih 5, do x3.
      const meter = (combo) => {
        const multiplier = comboMultiplier(combo)
        return { multiplier, progress: multiplier >= 3 ? 1 : (combo % 5) / 5 }
      }
      for (const event of events) {
        if (event.type === 'eat') {
          const { pkg } = event.item
          addScore(event.points, `+${event.points}`, { at: renderer.clientPoint(event.item), sub: `${pkg.id}==${pkg.version}` })
          setCombo(event.combo, meter(event.combo))
          if (comboMultiplier(event.combo) > comboMultiplier(event.combo - 1)) {
            announce(`x${comboMultiplier(event.combo)}`, `${event.combo} paketa bez konflikta`)
          }
          // Svakih 10 polja dužine: zmija je "porasla" i to se javlja.
          const milestone = Math.floor(engine.summary().length / LENGTH_MILESTONE) * LENGTH_MILESTONE
          if (milestone > lengthMilestone) {
            lengthMilestone = milestone
            const gained = session.getState().addTime(MILESTONE_TIME)
            popup(`len(python) == ${milestone}`, 'accent', { points: 100, sub: gained ? `+${gained} s` : null })
            sfx.play('grow')
          }
          sfx.play('eat', { step: event.combo })
          renderer.burst(event.item, pkg.color)
          const at = logId++
          setLog({ id: at, ok: true, text: `pip install ${pkg.id}==${pkg.version}` })
          setRequirements((list) => {
            const found = list.find((entry) => entry.name === pkg.id)
            if (found) {
              return list.map((entry) =>
                entry === found ? { ...entry, count: entry.count + 1, at } : entry,
              )
            }
            return [...list, { name: pkg.id, version: pkg.version, count: 1, at }]
          })
        } else if (event.type === 'conflict') {
          const { pkg } = event.item
          addScore(-CONFLICT_PENALTY, `Konflikt −${CONFLICT_PENALTY}`, {
            at: renderer.clientPoint(event.item),
            sub: `${pkg.id}${pkg.conflict}`,
          })
          setCombo(0, meter(0))
          sfx.play('conflict')
          renderer.burst(event.item, null, 10)
          renderer.shake(10)
          setLog({
            id: logId++,
            ok: false,
            text: `ResolutionImpossible: ${pkg.id}${pkg.conflict} ≠ ${pkg.id}==${pkg.version}`,
          })
        } else if (event.type === 'die') {
          setCombo(0, meter(0))
          sfx.play('crash')
          renderer.shake(16)
          popup(DEATH_TEXT[event.cause], 'danger')
          setLog({ id: logId++, ok: false, text: `Traceback: ${DEATH_TEXT[event.cause]}` })
          deathTimer = setTimeout(() => session.getState().end('failed', engine.summary()), DEATH_DELAY)
        }
      }
      const summary = engine.summary()
      setSummary(summary)
      setStats({ length: summary.length, conflicts: summary.conflicts })
    }

    function onKeyDown(event) {
      const dir = KEY_DIRS[event.code]
      if (!dir) return
      event.preventDefault() // strelice ne smeju da skroluju stranicu
      if (running()) engine.turn(dir)
    }

    // Najave i oznake bez mesta idu uz ivicu table dalju od glave zmije.
    let dockCheck = 0
    function followDock(dt) {
      dockCheck -= dt
      if (dockCheck > 0) return
      dockCheck = DOCK_CHECK
      const head = renderer.clientPoint(engine.view().body[0])
      const { dockEdge, setDockEdge } = session.getState()
      setDockEdge(edgeAwayFrom(canvas.getBoundingClientRect(), head.y, dockEdge))
    }

    const loop = (now) => {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      if (running()) {
        apply(engine.update(dt))
        followDock(dt)
      }
      if (session.getState().status !== 'ended') renderer.draw(engine.view(), dt)
      frame = requestAnimationFrame(loop)
    }

    frame = requestAnimationFrame(loop)
    window.addEventListener('keydown', onKeyDown)
    // Telefon: prevlačenje prstom po tabli skreće zmiju.
    const detachSwipe = attachSwipe(boxRef.current, (dir) => running() && engine.turn(dir))
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(deathTimer)
      observer.disconnect()
      detachSwipe()
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [session])

  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1">
        <div ref={boxRef} className="relative min-w-0 flex-1 touch-none overflow-hidden select-none">
          <canvas ref={canvasRef} className="absolute inset-0" />
        </div>
        <Requirements entries={requirements} />
      </div>
      <StatusBar log={log} stats={stats} />
    </div>
  )
}

/** Desni panel: requirements.txt koji se puni pojedenim paketima. */
function Requirements({ entries }) {
  return (
    <aside className="hidden w-52 shrink-0 flex-col border-l border-line bg-ink/40 md:flex lg:w-64">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-4 font-mono text-xs">
        <span className="grid h-4 w-4 place-items-center rounded-sm bg-raised text-[9px] text-fg-muted">
          txt
        </span>
        <span className="text-fg">requirements.txt</span>
      </div>
      <ol className="min-h-0 flex-1 overflow-hidden py-2 font-mono text-[13px] leading-6">
        {entries.length === 0 && (
          <li className="flex px-3 text-fg-unused">
            <LineNumber n={1} />
            <span># pojedi prvi paket…</span>
          </li>
        )}
        {entries.map((entry, index) => (
          <li key={entry.name} className="flex px-3">
            <LineNumber n={index + 1} />
            <span key={entry.at} className="min-w-0 animate-pop-in truncate">
              <span className="text-fg">{entry.name}</span>
              <span className="text-fg-muted">==</span>
              <span className="text-accent">{entry.version}</span>
              {entry.count > 1 && <span className="text-fg-unused">{`  # x${entry.count}`}</span>}
            </span>
          </li>
        ))}
      </ol>
    </aside>
  )
}

function LineNumber({ n }) {
  return <span className="w-7 shrink-0 pr-3 text-right text-fg-unused select-none">{n}</span>
}

function StatusBar({ log, stats }) {
  return (
    <div className="flex h-10 shrink-0 items-center justify-between gap-4 border-t border-line px-3 md:h-12 short:h-8 md:px-5 font-mono text-xs text-fg-muted">
      <span className="flex min-w-0 items-center gap-2">
        {log ? (
          <span key={log.id} className="flex min-w-0 animate-pop-in items-center gap-2">
            <span className={log.ok ? 'text-accent' : 'text-danger'}>{log.ok ? '✓' : '✗'}</span>
            <span className={`truncate ${log.ok ? 'text-fg' : 'text-danger'}`}>
              {log.ok && <span className="text-fg-unused">$ </span>}
              {log.text}
            </span>
          </span>
        ) : (
          <span className="truncate text-fg-unused">PyCharm</span>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-4">
        {stats.conflicts > 0 && <span className="text-danger">⚠ {stats.conflicts}</span>}
        <span>
          len(snake) = <span className="text-fg">{stats.length}</span>
        </span>
        <span className="hidden rounded-md border border-line px-2 py-0.5 lg:inline">Python 3.13 (.venv)</span>
      </span>
    </div>
  )
}
