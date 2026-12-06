import { useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio/sfx.js'
import { FLAWLESS_BONUS, comboMultiplier, createEngine, peekDuration } from './engine.js'
import { SYNTAX } from './stack.js'
import { PORTRAIT_QUERY, useMediaQuery } from '../../ui/useMediaQuery.js'

const IS_MAC = /mac|iphone|ipad/i.test(navigator.userAgentData?.platform ?? navigator.platform ?? '')
const FIND_USAGES_KEYS = IS_MAC ? ['⌥', 'F7'] : ['Alt', 'F7']
const WRONG_VISIBLE = 1500 // ms koliko pogrešan par ostaje otvoren
const HINT_VISIBLE = 1600 // ms koliko traje isticanje posle Find Usages
const NEXT_ROUND_DELAY = 750
const PEEK_DELAY = 350 // ms između nove table i "indeksiranja", da se vidi okretanje
const ROUND_TIME = 10 // s: očišćena tabla produžava partiju (pokriva i „Indexing…“ sledeće runde)
const FLAWLESS_TIME = 15 // s: runda bez promašaja

/*
 * Web Stack Memory (WebStorm): memorija sa parovima tehnologija i koda.
 * Par je kartica tehnologije (React) i kartica sa isečkom iz njenog fajla
 * (App.jsx: useState). Na početku runde kartice se kratko otvore
 * ("Indexing…"), a Alt+F7 (Find Usages) ističe par otvorene kartice.
 */
export default function WebStackMemory({ session, product }) {
  const [engine] = useState(createEngine)
  const [view, setView] = useState(() => engine.snapshot())
  const portrait = useMediaQuery(PORTRAIT_QUERY)
  const [last, setLast] = useState(null) // poslednji pronađeni par, za statusnu traku
  const controlsRef = useRef(null)

  useEffect(() => {
    const timers = new Set()
    let lastId = 0
    const later = (fn, ms) => {
      const timer = setTimeout(() => {
        timers.delete(timer)
        fn()
      }, ms)
      timers.add(timer)
    }
    const running = () => session.getState().status === 'running'
    const render = () => setView(engine.snapshot())

    function peek() {
      engine.startPeek()
      render()
      // "Indexing…": kartice se okreću u nizu, pa se isto tako zatvaraju.
      const cards = Math.min(10, engine.snapshot().pairsTotal)
      sfx.play('deal', { cards })
      later(() => {
        engine.endPeek()
        render()
        if (running()) sfx.play('deal', { cards })
      }, peekDuration(engine.snapshot().pairsTotal))
    }

    function startRound() {
      engine.newRound()
      render()
      later(peek, PEEK_DELAY)
    }

    function click(id) {
      if (!running()) return
      const events = engine.click(id)
      if (events.length === 0) return
      const { addScore, setCombo, popup, announce, setSummary } = session.getState()
      // Oznaka iskače nad upravo otvorenom karticom.
      const rect = document.querySelector(`[data-card-id="${id}"]`)?.getBoundingClientRect()
      const at = rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null
      const meter = (combo) => {
        const multiplier = comboMultiplier(combo)
        return { multiplier, progress: multiplier >= 3 ? 1 : (combo % 3) / 3 }
      }
      for (const event of events) {
        if (event.type === 'open') {
          sfx.play('flip')
        } else if (event.type === 'match') {
          addScore(event.points, `+${event.points}`, {
            at,
            sub: event.assisted ? `${event.tech.name} · Find Usages ½` : event.tech.name,
          })
          setCombo(event.combo, meter(event.combo))
          if (comboMultiplier(event.combo) > comboMultiplier(event.combo - 1)) {
            popup(`x${comboMultiplier(event.combo)}`, 'accent', { points: 100, sub: `${event.combo} para zaredom` })
          }
          sfx.play('match', { step: event.combo })
          setLast({ id: lastId++, ok: true, tech: event.tech })
        } else if (event.type === 'mismatch') {
          setCombo(0, meter(0))
          sfx.play('mismatch')
          const [a, b] = event.cards
          setLast({ id: lastId++, ok: false, text: `${label(a)} ≠ ${label(b)}` })
          later(() => {
            engine.closeWrong()
            render()
            if (running()) sfx.play('flip')
          }, WRONG_VISIBLE)
        } else if (event.type === 'cleared') {
          addScore(event.bonus)
          const gained = session.getState().addTime(event.flawless ? FLAWLESS_TIME : ROUND_TIME)
          const time = gained ? ` · +${gained} s` : ''
          announce(
            event.flawless ? 'Bez greške' : `Runda ${event.round} očišćena`,
            event.flawless ? `Runda ${event.round} · +${event.bonus} (+${FLAWLESS_BONUS})${time}` : `+${event.bonus}${time}`,
          )
          sfx.play('complete')
          later(() => {
            if (running()) startRound()
          }, NEXT_ROUND_DELAY)
        }
      }
      setSummary(engine.summary())
      render()
    }

    function findUsages() {
      if (!running()) return
      const result = engine.findUsages()
      const { popup, setSummary } = session.getState()
      if (result.type === 'no-charges' || result.type === 'need-open') sfx.play('error')
      if (result.type === 'no-charges') popup('Find Usages je potrošen', 'danger')
      else if (result.type === 'need-open') popup('Prvo otvori jednu karticu', 'danger')
      else {
        sfx.play('usages')
        setSummary(engine.summary())
        later(() => {
          engine.clearHint()
          render()
        }, HINT_VISIBLE)
      }
      render()
    }

    function onKeyDown(event) {
      if (event.code !== 'F7') return
      event.preventDefault()
      if (event.altKey && !event.repeat) findUsages()
    }

    controlsRef.current = { click, findUsages }

    // Prva tabla postoji od početka (zatvorena tokom odbrojavanja); indeksiranje kreće sa igrom.
    const unsubscribe = session.subscribe((state, previous) => {
      if (state.status === 'running' && previous.status === 'countdown') later(peek, PEEK_DELAY)
    })
    if (running() && engine.snapshot().phase === 'idle') later(peek, PEEK_DELAY)

    window.addEventListener('keydown', onKeyDown)
    return () => {
      unsubscribe()
      for (const timer of timers) clearTimeout(timer)
      controlsRef.current = null
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [engine, session])

  // Uspravan ekran (telefon): manje kolona, više redova (12 → 3x4, 16 → 4x4, 20 → 4x5).
  const cols = portrait ? (view.cards.length <= 12 ? 3 : 4) : view.cols
  const rows = Math.ceil(view.cards.length / cols)

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 p-2 sm:p-3 md:p-6">
        <div
          key={view.round}
          className="mx-auto grid h-full max-w-6xl animate-pop-in gap-2 md:gap-3"
          style={{
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
          }}
        >
          {view.cards.map((card) => (
            <Card
              key={card.id}
              card={card}
              product={product}
              peek={view.phase === 'peek'}
              hinted={view.hint === card.id}
              disabled={view.phase !== 'play' && view.phase !== 'wrong'}
              onPress={() => controlsRef.current?.click(card.id)}
            />
          ))}
        </div>
      </div>
      <StatusBar view={view} last={last} onFindUsages={() => controlsRef.current?.findUsages()} />
    </div>
  )
}

const label = (card) => (card.kind === 'tech' ? card.tech.name : card.tech.file)

const FACE_TONE = {
  hidden: 'border-line',
  open: 'border-fg-muted',
  matched: 'border-accent glow-accent',
  wrong: 'border-danger',
}

function Card({ card, product, peek, hinted, disabled, onPress }) {
  const faceUp = peek || card.state !== 'hidden'
  const clickable = !disabled && card.state === 'hidden'

  return (
    <button
      type="button"
      // Bez fokusa: klik ne sme da ostavi fokus koji bi Space/Enter ponovo "kliknuo".
      // Okreće se na pritisak (ne tek na otpuštanje tastera miša), bez fokusa koji bi
      // Space/Enter ponovo "kliknuo". Enter/Space na fokusiranoj kartici idu preko onClick-a.
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.preventDefault()
        onPress()
      }}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => event.detail === 0 && onPress()}
      disabled={!clickable}
      data-card-id={card.id}
      style={{ containerType: 'size' }}
      aria-label={faceUp ? label(card) : 'Zatvorena kartica'}
      className={`group relative min-h-0 perspective-distant ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
    >
      <div
        className={`relative h-full w-full transition-transform duration-300 ease-out-soft transform-3d ${faceUp ? 'rotate-y-180' : ''}`}
      >
        <CardBack product={product} hinted={hinted} clickable={clickable} />
        <div
          className={`absolute inset-0 overflow-hidden rounded-xl border bg-panel backface-hidden rotate-y-180 ${peek && card.state === 'hidden' ? 'border-line' : FACE_TONE[card.state]} ${card.state === 'matched' ? 'opacity-60 transition-opacity delay-500 duration-500' : ''}`}
        >
          <div key={card.state} className={card.state === 'wrong' ? 'h-full animate-shake' : 'h-full'}>
            {card.kind === 'tech' ? <TechFace tech={card.tech} /> : <CodeFace tech={card.tech} />}
          </div>
          {card.state === 'matched' && (
            <span className="absolute top-2 right-2 grid h-5 w-5 animate-pop-in place-items-center rounded-full bg-accent text-[11px] font-bold text-ink">
              ✓
            </span>
          )}
        </div>
      </div>
    </button>
  )
}

function CardBack({ product, hinted, clickable }) {
  return (
    <div
      className={`absolute inset-0 grid place-items-center rounded-xl border bg-raised backface-hidden transition duration-200 ease-out-soft ${hinted ? 'animate-pulse border-accent glow-accent' : 'border-line'} ${clickable ? 'group-hover:-translate-y-0.5 group-hover:border-accent/60' : ''}`}
    >
      <span className="pointer-events-none absolute inset-0 rounded-xl bg-[radial-gradient(circle_at_center,var(--color-line)_1px,transparent_1px)] bg-size-[14px_14px] opacity-40" />
      {product?.logo ? (
        <img src={product.logo} alt="" className="relative h-[min(2.5rem,30cqmin)] w-[min(2.5rem,30cqmin)] opacity-40 transition-opacity duration-200 group-hover:opacity-80" />
      ) : (
        <span className="relative font-mono text-lg font-bold text-fg-unused">{product?.short ?? 'WS'}</span>
      )}
      {hinted && (
        <span className="absolute bottom-2 font-mono text-[11px] text-accent">usage found</span>
      )}
    </div>
  )
}

const stackLogos = import.meta.glob('../../assets/stack/*.svg', { eager: true, query: '?url', import: 'default' })

function TechIcon({ tech, size = 'h-12 w-12 text-base' }) {
  const logo = stackLogos[`../../assets/stack/${tech.id}.svg`]
  if (!logo) {
    return (
      <span
        className={`grid shrink-0 place-items-center rounded-xl font-mono font-bold ${size}`}
        style={{ background: tech.color, color: tech.ink }}
      >
        {tech.abbr}
      </span>
    )
  }
  // Logo tehnologije na tamnoj pločici sa tankim okvirom u njenoj boji.
  return (
    <span
      role="img"
      aria-label={tech.name}
      className={`block shrink-0 rounded-xl bg-ink/70 bg-contain bg-center bg-no-repeat ${size}`}
      style={{
        backgroundImage: `url("${logo}")`,
        backgroundOrigin: 'content-box',
        padding: '0.55em',
        boxShadow: `inset 0 0 0 1px ${tech.color}66`,
      }}
    />
  )
}

function TechFace({ tech }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-[min(0.625rem,5cqmin)] p-[min(0.75rem,6cqmin)] text-center">
      <TechIcon tech={tech} size="h-[min(3rem,30cqmin)] w-[min(3rem,30cqmin)] text-[length:min(1rem,10cqmin)]" />
      <span className="text-[length:clamp(11px,10cqmin,16px)] leading-tight font-semibold">{tech.name}</span>
      <span className="font-mono text-[length:clamp(9px,7cqmin,11px)] text-fg-muted">{tech.category}</span>
    </div>
  )
}

/** Kartica sa kodom: tab sa imenom fajla i obojen isečak, kao u editoru. */
function CodeFace({ tech }) {
  return (
    <div className="flex h-full flex-col bg-ink/60 text-left">
      <div className="flex h-[clamp(1.25rem,15cqh,1.75rem)] shrink-0 items-center gap-1.5 border-b border-line px-2.5 font-mono text-[length:clamp(9px,7cqmin,11px)] text-fg-muted">
        <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: tech.color }} />
        <span className="truncate">{tech.file}</span>
      </div>
      <div className="flex min-h-0 flex-1 items-center p-[min(0.75rem,6cqmin)]">
        <code className="font-mono text-[length:clamp(9px,min(6.2cqi,9cqh),13px)] leading-[1.6] break-words whitespace-pre-wrap">
          {tech.tokens.map((token, index) => (
            <span key={index} style={{ color: SYNTAX[token.kind] }}>
              {token.text}
            </span>
          ))}
        </code>
      </div>
    </div>
  )
}

function StatusBar({ view, last, onFindUsages }) {
  return (
    <div className="flex h-10 shrink-0 items-center justify-between gap-4 border-t border-line px-3 md:h-12 short:h-8 md:px-5 font-mono text-xs text-fg-muted">
      <span className="flex min-w-0 items-center gap-2">
        {view.phase === 'peek' ? (
          <span className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
            <span className="truncate text-fg">Indexing…</span>
            <span className="hidden text-fg-unused md:inline">zapamti parove</span>
          </span>
        ) : last ? (
          <span key={last.id} className="flex min-w-0 animate-pop-in items-center gap-2">
            {last.ok ? (
              <>
                <span className="text-accent">✓</span>
                <TechIcon tech={last.tech} size="h-4 w-4 rounded text-[8px]" />
                <span className="truncate text-fg">{last.tech.name}</span>
                <span className="hidden text-fg-unused sm:inline">↔</span>
                <span className="hidden truncate text-fg sm:inline">{last.tech.file}</span>
              </>
            ) : (
              <>
                <span className="text-danger">✗</span>
                <span className="truncate text-danger">{last.text}</span>
              </>
            )}
          </span>
        ) : (
          <span className="text-fg-unused">WebStorm</span>
        )}
      </span>

      <span className="flex shrink-0 items-center gap-3 md:gap-4">
        <span className="hidden md:inline">
          Runda <span className="text-fg">{view.round}</span>
        </span>
        <span>
          parovi <span className="text-fg">{view.pairsTotal - view.pairsLeft}</span>/{view.pairsTotal}
        </span>
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={onFindUsages}
          disabled={view.charges === 0}
          className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5 transition-colors duration-150 enabled:hover:border-accent/60 enabled:hover:text-fg disabled:opacity-40"
        >
          <span className="hidden sm:inline">Find Usages</span>
          <span className="sm:hidden">Usages</span>
          <span className="hidden text-accent pointer-fine:inline">{FIND_USAGES_KEYS.join(IS_MAC ? '' : '+')}</span>
          <span className="flex gap-0.5">
            {Array.from({ length: 3 }, (_, index) => (
              <span
                key={index}
                className={`h-1.5 w-1.5 rounded-full ${index < view.charges ? 'bg-accent' : 'bg-line'}`}
              />
            ))}
          </span>
        </button>
      </span>
    </div>
  )
}
