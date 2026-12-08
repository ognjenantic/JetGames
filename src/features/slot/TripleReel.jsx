import { useCallback, useEffect, useRef, useState } from 'react'
import { music } from '../../audio/music.js'
import { sfx } from '../../audio/sfx.js'
import { PRODUCTS } from '../../data/products.js'
import Burst from '../../ui/Burst.jsx'
import Button from '../../ui/Button.jsx'
import IconButton from '../../ui/IconButton.jsx'
import { CloseIcon } from '../../ui/icons.jsx'
import ProductLogo from '../../ui/ProductLogo.jsx'
import ProductTheme from '../../ui/ProductTheme.jsx'
import { BETS, useWalletStore } from '../wallet/store.js'
import {
  MOTION,
  PAYOUT,
  REDUCED_MOTION,
  REELS,
  anticipationTime,
  makeStrips,
  payoutFor,
  planStop,
  randomBounce,
  randomStopAt,
  rollSpin,
  snapStop,
  stopPosition,
  stripAt,
} from './tripleReel.js'

/*
 * Slot aparat sa tri bubnja (otvara se sa tri brza pritiska na Space/SPIN u SlotReel-u).
 * Ne vodi u mini igru: svaki spin skida ulog sa salda (features/wallet), a tri ista proizvoda
 * na liniji dobitka donose ulog × množilac tog proizvoda (PAYOUT, tabela isplata na aparatu).
 * Na dobitku onLand(product) prebaci temu, a posle proslave aparat je spreman za sledeći spin.
 * Ulog se menja dugmadima − / + ili sa ← / →. X ili Esc vraća običan bubanj.
 *
 * Stanja: booting -> idle -> spinning (-> anticipation) -> win -> idle | idle.
 * Ishod se bira unapred (rollSpin), a jedna requestAnimationFrame petlja ga "odigra".
 */

const BOOT = 900 // ms paljenja aparata
const MAX_BLUR = 5 // px
const MAX_STRETCH = 0.28
const COINS = 28

const SIZES = { lg: { icon: 84, gap: 18 }, sm: { icon: 60, gap: 14 } }
const SMALL_QUERY = '(max-width: 639px), (max-height: 720px)'

const MESSAGES = {
  ready: 'Tri ista = dobitak',
  spinning: 'Srećno!',
  anticipation: '2 od 3…',
  near: 'Za dlaku!',
  lost: 'Bez linije',
  lowBet: 'Smanji ulog',
  broke: 'Odigraj igru',
}

// Tabela isplata: najveći dobitak prvi.
const PAYTABLE = [...PRODUCTS].sort((a, b) => (PAYOUT[b.id] ?? 0) - (PAYOUT[a.id] ?? 0))

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

function useSize() {
  const [small, setSmall] = useState(() => window.matchMedia?.(SMALL_QUERY).matches ?? false)
  useEffect(() => {
    const query = window.matchMedia?.(SMALL_QUERY)
    if (!query) return
    const onChange = () => setSmall(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return small ? SIZES.sm : SIZES.lg
}

/* Sijalice po obodu kabineta, redom u krug (gore, desno, dole, levo), u procentima. */
const BULBS = (() => {
  const across = 18
  const down = 9
  const at = (i, n) => `${((i + 0.5) / n) * 100}%`
  return [
    ...Array.from({ length: across }, (_, i) => ({ left: at(i, across), top: '0%' })),
    ...Array.from({ length: down }, (_, i) => ({ left: '100%', top: at(i, down) })),
    ...Array.from({ length: across }, (_, i) => ({ left: at(across - 1 - i, across), top: '100%' })),
    ...Array.from({ length: down }, (_, i) => ({ left: '0%', top: at(down - 1 - i, down) })),
  ]
})()
const BULB_COLORS = ['var(--accent-from)', 'var(--accent-via)', 'var(--accent-to)']

const BULB_CLASS = {
  spinning: 'bulbs-spinning',
  anticipation: 'slot-bulbs-hot',
  win: 'slot-bulbs-win',
}

export default function TripleReel({ previousId, onLand, onClose }) {
  const { icon, gap } = useSize()
  const balance = useWalletStore((s) => s.balance)
  const bet = useWalletStore((s) => s.bet)
  const [delta, setDelta] = useState(null) // { value, id }: −ulog / +dobitak iznad salda
  const [winner, setWinner] = useState(null) // id proizvoda poslednjeg dobitka (tabela isplata)
  const step = icon + gap
  const reelWidth = icon + 30
  const windowHeight = Math.round(step * 2.6)

  const [strips] = useState(makeStrips)
  const [initialOffsets] = useState(() => strips.map((strip) => Math.floor(Math.random() * strip.length)))
  const [view, setView] = useState({ offsets: initialOffsets, speeds: [0, 0, 0] })
  const [phase, setPhase] = useState('booting')
  const [outcome, setOutcome] = useState(null) // poznat tek od anticipation-a ili kraja okretanja
  const [message, setMessage] = useState(MESSAGES.ready)
  const [spins, setSpins] = useState(0)
  const [lever, setLever] = useState(0) // ključ animacije ručice

  const phaseRef = useRef('booting')
  const reelsRef = useRef(initialOffsets.map((offset) => ({ offset, speed: 0, velocity: 0, mode: 'idle' })))
  const runRef = useRef(null)
  const missesRef = useRef(0) // promašaji zaredom: sa njima raste šansa za liniju (winChance)
  const frameRef = useRef(0)
  const timersRef = useRef([])
  const cabinetRef = useRef(null)
  const propsRef = useRef({ previousId, onLand, onClose })

  useEffect(() => {
    propsRef.current = { previousId, onLand, onClose }
  }, [previousId, onLand, onClose])

  const showDelta = useCallback((value) => setDelta((d) => ({ value, id: (d?.id ?? 0) + 1 })), [])

  const go = useCallback((next) => {
    phaseRef.current = next
    setPhase(next)
  }, [])

  const later = useCallback((fn, ms) => {
    timersRef.current.push(setTimeout(fn, ms))
  }, [])

  // Paljenje: sijalice se pale redom, natpis zatreperi, zvuk "power on".
  useEffect(() => {
    sfx.play('powerOn')
    later(() => go('idle'), prefersReducedMotion() ? 0 : BOOT)
    const timers = timersRef.current
    return () => {
      cancelAnimationFrame(frameRef.current)
      timers.forEach(clearTimeout)
    }
  }, [go, later])

  /** Kratak pokret kabineta (udarac bubnja, tresenje na dobitku), preko Web Animations API-ja. */
  const jolt = useCallback((frames, duration) => {
    if (runRef.current?.reduced) return
    cabinetRef.current?.animate(frames, { duration, easing: 'ease-out' })
  }, [])

  const finish = useCallback(() => {
    const run = runRef.current
    const { outcome: result, motion } = run
    setOutcome(result)
    missesRef.current = result.win ? 0 : missesRef.current + 1
    if (result.win) {
      // Dobitak ide na saldo odmah, a aparat je posle proslave spreman za sledeći spin.
      const product = result.symbols[0]
      const payout = payoutFor(product, run.bet)
      useWalletStore.getState().deposit(payout)
      showDelta(payout)
      setWinner(product.id)
      go('win')
      setMessage(`+${payout} · ${product.name}`)
      sfx.play('jackpot')
      sfx.play('coins', { count: 16 })
      later(() => sfx.play('coins', { count: 12 }), 450)
      jolt(
        [-7, 6, -5, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        420,
      )
      propsRef.current.onLand?.(product)
      later(() => {
        go('idle')
        music.setIntensity(1)
      }, motion.win)
      return
    }
    go('idle')
    setMessage(run.anticipation ? MESSAGES.near : MESSAGES.lost)
    if (run.anticipation) sfx.play('nearMiss')
    music.setIntensity(1)
  }, [go, jolt, later, showDelta])

  const spin = useCallback(() => {
    if (phaseRef.current !== 'idle') return
    // Spin košta ulog; bez dovoljno poena aparat se samo strese.
    const wallet = useWalletStore.getState()
    const stake = wallet.bet
    if (!wallet.spend(stake)) {
      setMessage(wallet.balance >= BETS[0] ? MESSAGES.lowBet : MESSAGES.broke)
      sfx.play('error')
      jolt(
        [-5, 5, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        260,
      )
      return
    }
    showDelta(-stake)
    setWinner(null)

    const reduced = prefersReducedMotion()
    const motion = reduced ? REDUCED_MOTION : MOTION
    const result = rollSpin(strips, propsRef.current.previousId, missesRef.current)
    const stopAt = randomStopAt(motion)
    // Kada su prva dva ista, treći bubanj čeka da drugi stane, pa se vrti još duže.
    if (result.anticipation) stopAt[REELS - 1] = Infinity

    runRef.current = {
      start: null,
      last: null,
      outcome: result,
      motion,
      reduced,
      bet: stake,
      slammed: false,
      anticipation: false,
      tick: null,
    }
    reelsRef.current = reelsRef.current.map((reel, i) => ({
      offset: reel.offset,
      base: reel.offset,
      speed: 0,
      velocity: 0,
      mode: reduced ? 'run' : 'kick',
      stopAt: stopAt[i],
      stop: null,
      stopStart: 0,
      hit: false,
    }))

    setOutcome(null)
    setSpins((n) => n + 1)
    setMessage(MESSAGES.spinning)
    setLever((n) => n + 1)
    go('spinning')
    sfx.play('lever')
    sfx.play('spin')
    music.setIntensity(2)

    const onHit = (i, now) => {
      const run = runRef.current
      sfx.play('reelStop', { reel: i })
      jolt(
        [{ transform: 'translateY(0)' }, { transform: `translateY(${2 + i}px)` }, { transform: 'translateY(0)' }],
        170,
      )
      // Drugi bubanj je stao na istom proizvodu kao prvi: napetost na trećem.
      if (i === 1 && run.outcome.anticipation) {
        const extra = anticipationTime(run.motion, run.slammed)
        const third = reelsRef.current[REELS - 1]
        third.stopAt = now - run.start + extra
        run.anticipation = true
        const decel = run.slammed ? run.motion.slamAnticipationDecel : run.motion.anticipationDecel
        sfx.play('anticipation', { duration: (extra + decel) / 1000 })
        setOutcome(run.outcome)
        setMessage(MESSAGES.anticipation)
        go('anticipation')
      }
    }

    const frame = (now) => {
      const run = runRef.current
      run.start ??= now
      const dt = run.last === null ? 0 : Math.min(now - run.last, 50)
      run.last = now
      const t = now - run.start
      const reels = reelsRef.current

      reels.forEach((reel, i) => {
        const before = reel.offset
        if (reel.mode === 'kick') {
          // Trzaj unazad pre zaleta, kao kada ručica povuče bubanj.
          if (t < motion.kick) reel.offset = reel.base - motion.kickDistance * Math.sin((Math.PI * t) / motion.kick)
          else {
            reel.offset = reel.base
            reel.mode = 'run'
          }
        } else if (reel.mode === 'run') {
          reel.speed = Math.min(motion.maxSpeed, reel.speed + (motion.maxSpeed * dt) / motion.accel)
          reel.offset += reel.speed * dt
          const prev = reels[i - 1]
          // Levi sused mora prvi da zna gde koči, da bi bubnjevi stajali strogo s leva na desno.
          if (t >= reel.stopAt && !(prev && ['kick', 'run', 'snap'].includes(prev.mode))) {
            const prevBrake = !prev
              ? -Infinity
              : prev.mode === 'approach'
                ? now + (prev.stop.from - prev.offset) / prev.speed
                : prev.stopStart
            const third = i === REELS - 1 && run.anticipation
            const minDuration = !third
              ? motion.decel
              : run.slammed
                ? motion.slamAnticipationDecel
                : motion.anticipationDecel
            reel.stop = planStop({
              offset: reel.offset,
              speed: reel.speed,
              options: run.outcome.options[i],
              stripLength: strips[i].length,
              minDuration,
              delay: Math.max(0, prevBrake + motion.order - now),
              ...randomBounce(run.reduced),
            })
            reel.speed = reel.stop.speed
            reel.mode = 'approach'
          }
        } else if (reel.mode === 'snap') {
          // Turbo: vrti se dalje do svog trenutka, pa odmah škljocne na najbliže polje.
          reel.speed = Math.min(motion.maxSpeed, reel.speed + (motion.maxSpeed * dt) / motion.accel)
          reel.offset += reel.speed * dt
          if (now >= reel.brakeAt) {
            reel.stop = snapStop({
              offset: reel.offset,
              options: run.outcome.options[i],
              stripLength: strips[i].length,
              duration: motion.snap,
              ...randomBounce(run.reduced),
            })
            reel.stopStart = now
            reel.mode = 'stop'
          }
        } else if (reel.mode === 'approach') {
          // Punom brzinom do tačke kočenja; višak puta u ovom frejmu ide u vreme kočenja.
          reel.offset += reel.speed * dt
          if (reel.offset >= reel.stop.from) {
            reel.stopStart = now - (reel.offset - reel.stop.from) / reel.speed
            reel.mode = 'stop'
          }
        }
        if (reel.mode === 'stop') {
          const position = stopPosition(reel.stop, now - reel.stopStart)
          reel.offset = position.offset
          if (position.phase !== 'main' && !reel.hit) {
            reel.hit = true
            onHit(i, now)
          }
          if (position.phase === 'done') reel.mode = 'done'
        }
        reel.velocity = dt ? Math.abs(reel.offset - before) / dt : 0
      })

      // Klik kada polje pređe liniju, samo za poslednji bubanj koji se još vrti.
      const active = reels.findLastIndex((reel) => reel.mode !== 'done')
      if (active >= 0) {
        const tick = `${active}:${Math.round(reels[active].offset)}`
        if (run.tick !== null && tick !== run.tick) sfx.play('tick', { speed: reels[active].velocity * step })
        run.tick = tick
      }

      setView({ offsets: reels.map((reel) => reel.offset), speeds: reels.map((reel) => reel.velocity) })

      if (reels.every((reel) => reel.mode === 'done')) {
        finish()
        return
      }
      frameRef.current = requestAnimationFrame(frame)
    }

    frameRef.current = requestAnimationFrame(frame)
  }, [strips, go, jolt, finish, step, showDelta])

  /**
   * Turbo (pritisak tokom okretanja): bubnjevi se zaključavaju s leva na desno, jedan za drugim
   * na `snapGap`, posle onih koji već koče. Kad su prva dva ista, treći i dalje zadrži kratku napetost.
   */
  const slam = useCallback(() => {
    const run = runRef.current
    if (!run || run.slammed || run.start === null) return
    run.slammed = true
    const { motion } = run
    const now = performance.now()
    let lastHit = now - motion.snapGap
    reelsRef.current.forEach((reel, i) => {
      if (reel.mode === 'done') return
      if (reel.mode === 'stop') {
        lastHit = Math.max(lastHit, reel.stopStart + reel.stop.duration)
        return
      }
      if (i === REELS - 1 && run.outcome.anticipation) {
        // Napetost je već počela: skrati je i isplaniraj kočenje ponovo (kraće).
        if (run.anticipation) {
          reel.stopAt = Math.min(reel.stopAt, now - run.start + motion.slamAnticipation)
          if (reel.mode === 'approach') reel.mode = 'run'
        }
        return
      }
      reel.brakeAt = Math.max(now, lastHit + motion.snapGap - motion.snap)
      lastHit = reel.brakeAt + motion.snap
      reel.mode = 'snap'
    })
    sfx.play('turbo', { duration: Math.max(0.2, (lastHit - now) / 1000) })
  }, [])

  const press = useCallback(() => {
    if (phaseRef.current === 'idle') spin()
    else if (phaseRef.current === 'spinning' || phaseRef.current === 'anticipation') slam()
  }, [spin, slam])

  /**
   * Ulog se menja samo dok aparat miruje. Promena vraća brojač promašaja na nulu, da se šansa
   * za liniju (raste sa promašajima) ne bi skupljala malim ulogom pa naplatila velikim.
   */
  const changeBet = useCallback((direction) => {
    if (phaseRef.current !== 'idle' && phaseRef.current !== 'booting') return
    const before = useWalletStore.getState().bet
    if (useWalletStore.getState().stepBet(direction) === before) return
    missesRef.current = 0
    sfx.play('tab')
  }, [])

  const close = useCallback(() => {
    if (phaseRef.current === 'win') return
    cancelAnimationFrame(frameRef.current)
    music.setIntensity(1)
    propsRef.current.onClose()
  }, [])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.code === 'Escape') {
        close()
        return
      }
      if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
        event.preventDefault()
        changeBet(event.code === 'ArrowLeft' ? -1 : 1)
        return
      }
      if (event.code !== 'Space') return
      event.preventDefault()
      if (!event.repeat) press()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [press, close, changeBet])

  const hot = phase === 'anticipation'
  const won = phase === 'win'
  const busy = phase === 'spinning' || hot
  const betLocked = phase !== 'idle' && phase !== 'booting'
  const matched = outcome?.anticipation ? outcome.symbols[0] : null
  const noFocus = (event) => event.preventDefault()

  return (
    <>
      {/* Napetost: sve osim aparata se zatamni. */}
      {hot && <div aria-hidden="true" className="slot-vignette" />}

      <div className="relative z-10 flex flex-col items-center gap-6">
        <div className="relative">
          <ProductTheme product={hot ? matched : null} className={`rounded-[28px] ${hot ? 'slot-tension' : ''}`}>
            <div
              ref={cabinetRef}
              className={`slot-cabinet neon-frame relative rounded-[28px] border border-line-strong px-6 pt-4 pb-5 sm:px-8 ${
                BULB_CLASS[phase] ?? ''
              } ${phase === 'booting' ? 'slot-boot' : ''} ${hot ? 'neon-fever' : ''}`}
            >
              <div aria-hidden="true" className="pointer-events-none absolute inset-2.5">
                {BULBS.map((bulb, i) => (
                  <span
                    key={i}
                    className="bulb"
                    style={{
                      ...bulb,
                      '--i': i,
                      '--bulb-color': BULB_COLORS[i % BULB_COLORS.length],
                      animationDelay:
                        phase === 'booting' ? undefined : `calc(var(--chase, 1.6s) * ${(-i / BULBS.length).toFixed(3)})`,
                    }}
                  />
                ))}
              </div>

              {!won && (
                <IconButton
                  label="Zatvori (Esc)"
                  className="absolute top-2.5 right-2.5 z-30"
                  onMouseDown={noFocus}
                  onClick={close}
                >
                  <CloseIcon />
                </IconButton>
              )}

              {/* Marquee. */}
              <div className="flex h-10 items-center justify-center">
                <span
                  className={`arcade-text text-sm sm:text-base ${phase === 'booting' ? 'slot-flicker' : ''} ${
                    won ? 'blink-arcade' : ''
                  }`}
                >
                  <span className="glow-fill">{won ? 'Jackpot' : 'JetBrains Slots'}</span>
                </span>
              </div>

              {/* Tabela isplata: tri ista = ulog × množilac. */}
              <ul aria-label="Isplate za tri ista" className="mt-1 flex justify-center gap-0.5 sm:gap-1.5">
                {PAYTABLE.map((product) => {
                  const hit = won && winner === product.id
                  return (
                    <li
                      key={product.id}
                      title={`${product.name}: ulog × ${PAYOUT[product.id]}`}
                      className={`flex flex-col items-center gap-0.5 rounded-md px-1 py-1 font-mono text-[10px] leading-none tabular-nums sm:text-[11px] ${
                        hit ? 'slot-pay-hit bg-white/10 text-accent' : 'text-fg-muted'
                      }`}
                    >
                      <ProductLogo product={product} size={icon < 70 ? 18 : 22} />×{PAYOUT[product.id]}
                    </li>
                  )
                })}
              </ul>

              {/* Bubnjevi sa linijom dobitka. */}
              <div className="relative mt-2 flex gap-2.5 sm:gap-3.5">
                <span className="slot-payline-marker slot-payline-marker-left" />
                <span className="slot-payline-marker slot-payline-marker-right" />
                {Array.from({ length: REELS }, (_, i) => (
                  <Reel
                    key={i}
                    index={i}
                    strip={strips[i]}
                    offset={view.offsets[i]}
                    speed={view.speeds[i] * step}
                    icon={icon}
                    step={step}
                    width={reelWidth}
                    height={windowHeight}
                    hot={hot && i === REELS - 1 ? matched : null}
                    highlight={won ? 'win' : hot && i < REELS - 1 ? 'pulse' : null}
                  />
                ))}
                {won && <span aria-hidden="true" className="slot-payline" />}
                {won && <Burst sparks={24} distance={230} rings={3} flatten={0.55} />}
                {won && <Coins />}
              </div>

              {/* Ulog (− / +, ← / →) i saldo poena. */}
              <div className="mt-4 flex flex-wrap items-stretch justify-between gap-2 font-mono text-[11px] sm:text-xs">
                <div className="flex items-center rounded-lg border border-line-strong bg-ink pl-2.5">
                  <span className="text-fg-unused">ULOG</span>
                  <IconButton
                    label="Manji ulog (←)"
                    sound={null}
                    className="ml-1 text-base disabled:pointer-events-none disabled:opacity-35"
                    disabled={betLocked || bet <= BETS[0]}
                    onMouseDown={noFocus}
                    onClick={() => changeBet(-1)}
                  >
                    −
                  </IconButton>
                  <span className="slot-led min-w-[4.5ch] text-center tabular-nums">{bet}</span>
                  <IconButton
                    label="Veći ulog (→)"
                    sound={null}
                    className="text-base disabled:pointer-events-none disabled:opacity-35"
                    disabled={betLocked || bet >= BETS[BETS.length - 1]}
                    onMouseDown={noFocus}
                    onClick={() => changeBet(1)}
                  >
                    +
                  </IconButton>
                </div>
                <div className="relative flex items-center gap-2 rounded-lg border border-line-strong bg-ink px-3">
                  <span className="text-fg-unused">SALDO</span>
                  <span
                    key={balance}
                    className={`slot-led slot-led-text tabular-nums ${balance < bet ? 'slot-led-low' : ''}`}
                  >
                    {balance}
                  </span>
                  {delta && (
                    <span
                      key={delta.id}
                      aria-hidden="true"
                      className={`slot-delta ${delta.value > 0 ? 'text-accent' : 'text-fg-muted'}`}
                    >
                      {delta.value > 0 ? `+${delta.value}` : `−${-delta.value}`}
                    </span>
                  )}
                </div>
              </div>

              {/* LED displej. */}
              <div className="mt-2 flex items-center justify-between gap-4 rounded-lg border border-line-strong bg-ink px-3 py-2 font-mono text-[11px] sm:text-xs">
                <span className="text-fg-unused">
                  SPIN <span className="slot-led">{String(spins).padStart(3, '0')}</span>
                </span>
                <span
                  key={message}
                  className={`slot-led slot-led-text truncate ${hot || won ? 'blink-arcade' : ''}`}
                >
                  {message}
                </span>
              </div>
            </div>
          </ProductTheme>

          {/* Ručica desno od kabineta. */}
          <button
            type="button"
            aria-label="Povuci ručicu"
            title="Povuci ručicu"
            className="slot-lever absolute top-1/2 left-full ml-3 hidden -translate-y-1/2 cursor-pointer outline-none disabled:cursor-default sm:block"
            disabled={phase !== 'idle'}
            onMouseDown={noFocus}
            onClick={press}
          >
            <span className="slot-lever-plate" />
            <span key={lever} className={`slot-lever-arm ${lever ? 'slot-lever-pull' : ''}`}>
              <span className="slot-lever-ball bg-accent-gradient" />
            </span>
            <span className="slot-lever-hub" />
          </button>
        </div>

        <Button
          size="lg"
          sound={null}
          className="min-w-40"
          onMouseDown={noFocus}
          onClick={press}
          disabled={phase === 'booting' || won}
        >
          {busy ? 'STOP' : 'SPIN'}
        </Button>
      </div>
    </>
  )
}

/** Jedan bubanj: beskonačna traka u prozoru sa senkom cilindra, staklom i motion blur-om. */
function Reel({ index, strip, offset, speed, icon, step, width, height, hot, highlight }) {
  const blur = Math.min(MAX_BLUR, speed * 0.9)
  const stretch = Math.min(MAX_STRETCH, speed * 0.07)
  const scale = stretch > 0.01 ? ` scale(${1 - stretch * 0.35}, ${1 + stretch})` : ''
  const filterId = `slot-machine-blur-${index}`
  const center = Math.round(offset)

  const visible = []
  for (let k = center - 2; k <= center + 2; k++) visible.push(k)

  const reelWindow = (
    <div
      className={`slot-window relative overflow-hidden rounded-xl ${hot ? 'neon-frame neon-fever' : ''}`}
      style={{ width, height }}
    >
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <filter id={filterId} x="-10%" y="-50%" width="120%" height="200%">
          <feGaussianBlur stdDeviation={`0 ${blur.toFixed(2)}`} />
        </filter>
      </svg>
      <div className="absolute inset-0" style={{ filter: blur > 0.3 ? `url(#${filterId})` : undefined }}>
        {visible.map((k) => {
          const product = stripAt(strip, k)
          const onLine = k === center && highlight
          const y = height / 2 + (offset - k) * step - icon / 2
          return (
            <div
              key={k}
              className="absolute left-1/2"
              style={{ top: 0, marginLeft: -icon / 2, transform: `translateY(${y}px)${scale}` }}
            >
              <div
                className={onLine ? (highlight === 'win' ? 'slot-icon-win' : 'slot-icon-pulse') : undefined}
                style={onLine ? { animationDelay: `${index * 90}ms` } : undefined}
              >
                <ProductTheme product={product} animated={false} className={`rounded-2xl ${onLine ? 'glow-accent' : ''}`}>
                  <ProductLogo product={product} size={icon} />
                </ProductTheme>
              </div>
            </div>
          )
        })}
      </div>
      <span aria-hidden="true" className="slot-glass" />
    </div>
  )

  return hot ? <ProductTheme product={hot} className="rounded-xl">{reelWindow}</ProductTheme> : reelWindow
}

/** Novčići koji vrcnu iz linije dobitka i padaju, u bojama izvučenog proizvoda. */
function Coins() {
  const [coins] = useState(() =>
    Array.from({ length: COINS }, (_, i) => {
      const side = i % 2 ? 1 : -1
      return {
        x: `${side * (30 + Math.random() * 240)}px`,
        peak: `${-(90 + Math.random() * 150)}px`,
        fall: `${140 + Math.random() * 180}px`,
        spin: `${side * (180 + Math.random() * 540)}deg`,
        delay: `${Math.random() * 380}ms`,
        color: BULB_COLORS[i % BULB_COLORS.length],
      }
    }),
  )
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30">
      {coins.map((coin, i) => (
        <span
          key={i}
          className="slot-coin"
          style={{
            '--x': coin.x,
            '--peak': coin.peak,
            '--fall': coin.fall,
            '--spin': coin.spin,
            '--coin': coin.color,
            animationDelay: coin.delay,
          }}
        />
      ))}
    </div>
  )
}
