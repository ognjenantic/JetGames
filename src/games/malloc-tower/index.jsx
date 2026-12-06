import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio/sfx.js'
import { COMBO_STEP, PAGE_BLOCKS, comboMultiplier, createEngine } from './engine.js'
import { createRenderer, layoutFor, readTheme } from './render.js'

const DROP_KEYS = new Set(['Space', 'Enter', 'NumpadEnter', 'ArrowDown', 'KeyS'])
const DEATH_DELAY = 1500 // ms: igrač vidi SIGSEGV pre ekrana sa rezultatom
const BROKEN_STREAK = 6 // od ovoliko poravnatih zaredom se prekid posebno javlja
const PAGE_TIME = 6 // s: puna stranica (8 blokova) produžava partiju

/** Greške alokacije za odsečen deo bloka (natpis i drugi red oznake). */
const CUT_LABEL = {
  misaligned: (e) => ['misaligned', `${e.bytes} B padding`],
  overflow: (e) => ['heap-buffer-overflow', `${e.bytes} B desno od bloka od ${e.region} B`],
  underflow: (e) => ['buffer underflow', `${e.bytes} B levo od bloka od ${e.region} B`],
  fragmentation: (e) => ['heap fragmentation', `${e.bytes} B leaked`],
}

/*
 * Malloc Tower (CLion): toranj od memorijskih blokova. Blok klizi iznad vrha
 * tornja, Space/klik ga spušta. Poravnat blok (PERFECT) zadržava širinu i gradi
 * combo, a na svaka 3 zaredom realloc vraća 16 B. Višak koji visi se odseca kao
 * greška alokacije (misaligned, heap-buffer-overflow, underflow, fragmentacija),
 * a blok koji promaši toranj je Segmentation fault i kraj partije. Na svakih
 * 8 blokova stranica od 4 KiB je puna i sledeća počinje page fault-om; od
 * treće stranice neki blokovi su swapped out (2x poena).
 * Logika je u engine.js, crtanje u render.js.
 */
export default function MallocTower({ session, product }) {
  const boxRef = useRef(null)
  const canvasRef = useRef(null)
  const dropRef = useRef(() => {})
  const [hud, setHud] = useState({ width: 256, used: 0, leaked: 0, frag: 0, page: 0, pageFill: 0, last: null, swap: false })

  useEffect(() => {
    // Oblik table na početku bira raspored partije (uska tabla na telefonu: kraći hod, viši blokovi).
    const layout = layoutFor(boxRef.current.clientWidth, boxRef.current.clientHeight)
    const engine = createEngine(layout)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const renderer = createRenderer(canvasRef.current, readTheme(boxRef.current, product), { reducedMotion, layout })
    let frame
    let last = performance.now()
    let deathTimer
    let lastHud = ''

    const running = () => session.getState().status === 'running'

    const observer = new ResizeObserver(([entry]) => {
      renderer.resize(entry.contentRect.width, entry.contentRect.height)
    })
    observer.observe(boxRef.current)

    function syncHud() {
      const next = engine.hud()
      const key = JSON.stringify(next)
      if (key !== lastHud) {
        lastHud = key
        setHud(next)
      }
    }

    function apply(events) {
      if (events.length === 0) return
      const { addScore, setCombo, popup, announce, setSummary, fx } = session.getState()
      // Oznake idu pored tornja, ispod vrha (gde se ništa ne kreće), po mogućstvu na zadatoj strani;
      // nova oznaka na istoj strani sklanja staru. U jednom spuštanju (npr. greška + prekid niza +
      // swapped out) svaka strana dobija samo jednu oznaku. Kada pored tornja nema mesta (uska tabla),
      // oznaka ide u dok na vrhu table, iznad bloka koji klizi.
      const taken = new Set()
      const side = (prefer) => {
        const spot = renderer.sideSpot(engine.view(), prefer, taken)
        if (!spot) return {}
        taken.add(spot.side)
        return { at: spot.at, anchor: spot.anchor, slot: spot.side }
      }
      const meter = (combo) => {
        const multiplier = comboMultiplier(combo)
        setCombo(combo, { multiplier, progress: multiplier >= 3 ? 1 : (combo % COMBO_STEP) / COMBO_STEP })
      }
      for (const event of events) {
        switch (event.type) {
          case 'perfect': {
            addScore(event.points, `+${event.points}`, {
              ...side('right'),
              variant: 'alloc',
              sub: [event.swap ? 'swapped in · 2x' : 'aligned', event.grown && `realloc +${event.grown} B`]
                .filter(Boolean)
                .join(' · '),
            })
            meter(event.combo)
            const multiplier = comboMultiplier(event.combo)
            if (multiplier > comboMultiplier(event.combo - 1)) announce(`x${multiplier}`, `${event.combo} poravnatih zaredom`)
            renderer.perfect(event)
            sfx.play('place', { step: event.combo })
            sfx.play('perfect', { step: event.combo })
            if (event.swap) sfx.play('swapin')
            break
          }
          case 'realloc':
            renderer.realloc(event)
            sfx.play('realloc')
            break
          case 'cut': {
            const lost = session.getState().combo
            const [text, sub] = CUT_LABEL[event.kind](event)
            addScore(event.points)
            // Greška iskače na strani na kojoj je višak odsečen, prekid niza na drugoj.
            popup(text, 'danger', { ...side(event.side), variant: 'alloc', sub })
            meter(0)
            if (event.kind !== 'misaligned') fx('shake', { tone: 'danger', strength: event.kind === 'fragmentation' ? 8 : 5 })
            if (lost >= BROKEN_STREAK) {
              popup(`Niz od ${lost} prekinut`, 'danger', { ...side(event.side === 'right' ? 'left' : 'right'), variant: 'alloc' })
            }
            renderer.cut(event)
            sfx.play('place', { step: 0 })
            sfx.play('slice', { big: event.kind === 'fragmentation' })
            if (event.swap) sfx.play('swapin')
            break
          }
          case 'page': {
            addScore(event.points)
            const gained = session.getState().addTime(PAGE_TIME)
            announce('Page fault', `Nova stranica memorije · +${event.points}${gained ? ` · +${gained} s` : ''}`)
            renderer.page(event)
            sfx.play('pagefault')
            break
          }
          case 'swap':
            popup('swapped out', 'danger', { ...side('left'), variant: 'alloc', sub: '2x poena' })
            sfx.play('swapout')
            break
          case 'segfault':
            meter(0)
            fx('shake', { tone: 'danger', strength: 12 })
            renderer.segfault(event)
            sfx.play('segfault')
            deathTimer = setTimeout(() => session.getState().end('failed', engine.summary()), DEATH_DELAY)
            break
          default:
            break
        }
      }
      setSummary(engine.summary())
      syncHud()
    }

    dropRef.current = () => {
      if (running()) apply(engine.drop())
    }

    function onKeyDown(event) {
      if (!DROP_KEYS.has(event.code)) return
      event.preventDefault() // Space ne sme da skroluje stranicu ni da "klikne" dugme
      if (!event.repeat && running()) apply(engine.drop())
    }

    const loop = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      if (running()) apply(engine.update(dt))
      if (session.getState().status !== 'ended') renderer.draw(engine.view(), running() ? dt : 0)
      frame = requestAnimationFrame(loop)
    }

    frame = requestAnimationFrame(loop)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(deathTimer)
      observer.disconnect()
      dropRef.current = () => {}
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [session, product])

  return (
    <div className="flex h-full flex-col">
      <div
        ref={boxRef}
        className="relative min-h-0 flex-1 touch-none overflow-hidden select-none"
        onPointerDown={(event) => {
          if (event.button === 0) dropRef.current()
        }}
      >
        <canvas ref={canvasRef} className="absolute inset-0" />
      </div>
      <StatusBar hud={hud} />
    </div>
  )
}

/** Statusna traka: poslednja alokacija ili greška (kao ASan izlaz), heap i stranica. */
function StatusBar({ hud }) {
  const { last } = hud
  return (
    <div className="flex h-10 shrink-0 items-center justify-between gap-4 border-t border-line px-3 font-mono text-xs text-fg-muted md:h-12 short:h-8 md:px-5">
      <span className="flex min-w-0 items-center gap-2">
        {last ? (
          <span key={`${last.text}${last.detail}`} className="flex min-w-0 animate-pop-in items-center gap-2">
            <span className={last.ok ? 'text-accent' : 'text-danger'}>{last.ok ? '✓' : '✗'}</span>
            <span className={`truncate ${last.ok ? 'text-fg' : 'text-danger'}`}>{last.text}</span>
            {last.detail && <span className="hidden shrink-0 text-fg-muted sm:inline">{last.detail}</span>}
          </span>
        ) : (
          <span className="truncate text-fg-unused">CLion</span>
        )}
      </span>

      <HeapMeter used={hud.used} leaked={hud.leaked} frag={hud.frag} />

      <span className="flex shrink-0 items-center gap-3">
        {hud.swap && (
          <span className="animate-pop-in rounded-md border border-danger/60 px-2 py-0.5 text-danger">swap</span>
        )}
        <span>
          blok <span className="text-fg">{hud.width} B</span>
        </span>
        <PageMeter page={hud.page} fill={hud.pageFill} />
      </span>
    </div>
  )
}

/** Stranica: koliko je blokova na njoj; kad se svih 8 popuni, sledeći blok izaziva page fault. */
function PageMeter({ page, fill }) {
  return (
    <span className="flex items-center gap-2" title={`Stranica ${page + 1}: ${fill}/${PAGE_BLOCKS} blokova`}>
      <span className="hidden sm:inline">
        stranica <span className="text-fg">{page + 1}</span>
      </span>
      <span className="flex gap-0.5">
        {Array.from({ length: PAGE_BLOCKS }, (_, i) => (
          <span key={i} className={`h-2.5 w-1.5 rounded-sm ${i < fill ? 'bg-accent' : 'bg-line'}`} />
        ))}
      </span>
    </span>
  )
}

/** Heap: zauzeti bajtovi i deo izgubljen na fragmentaciju (crveno). */
function HeapMeter({ used, leaked, frag }) {
  const total = Math.max(1, used + leaked)
  return (
    <span className="relative hidden h-6 w-56 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line md:flex">
      <span
        className="absolute inset-y-0 left-0 bg-accent/20 transition-[width] duration-500 ease-out-soft"
        style={{ width: `${(used / total) * 100}%` }}
      />
      <span
        className="absolute inset-y-0 right-0 bg-danger/25 transition-[width] duration-500 ease-out-soft"
        style={{ width: `${(leaked / total) * 100}%` }}
      />
      <span className="relative">
        heap <span className="text-fg">{used} B</span>
        {leaked > 0 && <span className="text-danger"> · frag {frag}%</span>}
      </span>
    </span>
  )
}
