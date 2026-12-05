import { useCallback, useEffect, useRef, useState } from 'react'
import { music } from '../../audio/music.js'
import { sfx } from '../../audio/sfx.js'
import { PRODUCTS } from '../../data/products.js'
import Burst from '../../ui/Burst.jsx'
import Button from '../../ui/Button.jsx'
import ProductLogo from '../../ui/ProductLogo.jsx'
import ProductTheme from '../../ui/ProductTheme.jsx'
import { pickProduct } from './pickProduct.js'

const ICON_SIZE = 96
const ICON_GAP = 28
const STEP = ICON_SIZE + ICON_GAP
const VISIBLE_ICONS = 3
const WINDOW_HEIGHT = VISIBLE_ICONS * ICON_SIZE + (VISIBLE_ICONS - 1) * ICON_GAP
const CENTER = WINDOW_HEIGHT / 2

// Ikone postepeno nestaju ka gornjoj i donjoj ivici, bez okvira oko bubnja.
const FADE_MASK = 'linear-gradient(to bottom, transparent 0%, black 32%, black 68%, transparent 100%)'

// Tajming animacije (ms) i oblik pokreta.
const TIMING = {
  spin: 4200, // trenutni zalet pa dugo kočenje; poslednja ikona pre cilja "skoro" stane (near-miss)
  settle: 380, // dolazak na cilj posle prebačaja ili podbačaja (bounce)
  reveal: 1300, // pauza na pobedniku pre prelaska na banner (za to vreme tema pređe u boju pobednika)
}
const REDUCED_TIMING = { spin: 500, settle: 0, reveal: 600 }
const STOP_DURATION = 450 // brzo kočenje kada korisnik pritisne Space tokom okretanja
const IDLE_SPEED = STEP / 1600 // px/ms: dok se čeka SPIN, bubanj se polako vrti (jedna ikona za 1,6 s)
const OVERSHOOT = STEP * 0.22
const MAX_BLUR = 4 // px, samo vertikalno (motion blur u pravcu okretanja)
const MAX_STRETCH = 0.3 // pri velikoj brzini logo se izduži po vertikali (do +30%) i malo suzi
const BLUR_FILTER_ID = 'slot-reel-motion-blur'

// Kabinet oko bubnja: unutrašnji razmak i "sijalice" po obodu (jure, brže dok se vrti, trepnu na pobedi).
const CABINET_PAD = 22
const CABINET_W = ICON_SIZE * 2 + CABINET_PAD * 2
const CABINET_H = WINDOW_HEIGHT + CABINET_PAD * 2
const BULB_INSET = 10
const BULB_COUNT = 28
const BULB_COLORS = ['var(--accent-from)', 'var(--accent-via)', 'var(--accent-to)']

/** Ravnomerno raspoređene tačke po obodu pravougaonika (u px, od gornjeg levog ugla kabineta). */
function bulbPositions() {
  const w = CABINET_W - BULB_INSET * 2
  const h = CABINET_H - BULB_INSET * 2
  const perimeter = 2 * (w + h)
  return Array.from({ length: BULB_COUNT }, (_, i) => {
    let d = (i / BULB_COUNT) * perimeter
    let x
    let y
    if (d < w) [x, y] = [d, 0]
    else if ((d -= w) < h) [x, y] = [w, d]
    else if ((d -= h) < w) [x, y] = [w - d, h]
    else [x, y] = [0, h - (d - w)]
    return { x: x + BULB_INSET, y: y + BULB_INSET }
  })
}
const BULBS = bulbPositions()

const N = PRODUCTS.length
const productAt = (index) => PRODUCTS[((index % N) + N) % N]

const easeOutSpin = (p) => 1 - Math.pow(1 - p, 3.5)
const easeInOutCubic = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2)

/** Pozicija bubnja (u px) u trenutku `t` od početka okretanja. */
function reelOffset(t, from, to, timing) {
  const { spin, settle } = timing
  const overshoot = settle ? (timing.overshoot ?? OVERSHOOT) : 0

  // Ease-out kriva ima najveću brzinu na početku: bubanj odmah dobije zalet, pa usporava.
  if (t < spin) return from + (to + overshoot - from) * easeOutSpin(t / spin)
  t -= spin
  if (t < settle) return to + overshoot - overshoot * easeInOutCubic(t / settle)
  return to
}

const rand = (min, max) => min + Math.random() * (max - min)

/*
 * Svako okretanje je drugačije, kao na pravim aparatima: najčešće srednje trajanje,
 * ponekad brzo "škljocne", a ponekad se dugo "zateže" pre nego što stane.
 */
function randomTiming() {
  const roll = Math.random()
  let spin
  let cycles
  if (roll < 0.2) {
    spin = rand(2600, 3200) // brzo
    cycles = Math.round(rand(4, 5))
  } else if (roll < 0.8) {
    spin = rand(3600, 4800) // normalno
    cycles = Math.round(rand(6, 7))
  } else {
    spin = rand(5400, 6800) // dugo zatezanje
    cycles = Math.round(rand(8, 10))
  }
  return {
    timing: {
      spin,
      settle: rand(280, 520),
      reveal: TIMING.reveal,
      // Pozitivno: prođe malo preko cilja pa se vrati. Negativno: stane malo pre cilja pa se dogura.
      overshoot: STEP * rand(0.12, 0.34) * (Math.random() < 0.5 ? -1 : 1),
    },
    cycles,
  }
}

const prefersReducedMotion =() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/*
 * Ishod se bira unapred preko pickProduct(), animacija ga samo "odigra",
 * čim bubanj stane zove se onLand(product) (tema prelazi na izvučeni proizvod),
 * a posle kratkog prikaza pobednika onResult(product).
 *
 * Bubanj je beskonačna traka: ikona sa indeksom k stoji u centru kada je offset === k * STEP,
 * a crtaju se samo ikone oko trenutne pozicije.
 */
// Slot aparat sa tri bubnja: tri brza pritiska na Space ili SPIN (mogu i mešano) u ovom prozoru.
const TRIPLE_WINDOW = 650 // ms
const TRIPLE_TAPS = 3

export default function SlotReel({ previousId, onLand, onResult, onMachine }) {
  const startIndex = Math.max(0, PRODUCTS.findIndex((product) => product.id === previousId))

  const [offset, setOffset] = useState(startIndex * STEP)
  const [speed, setSpeed] = useState(0) // px/ms, za zamućenje i izduženje
  const [phase, setPhase] = useState('idle') // 'idle' | 'spinning' | 'landed'
  const [winnerIndex, setWinnerIndex] = useState(null)

  const offsetRef = useRef(offset)
  const frameRef = useRef(0)
  const idleFrameRef = useRef(0)
  const timeoutRef = useRef(0)
  const onResultRef = useRef(onResult)
  const onLandRef = useRef(onLand)
  const stopRequestedRef = useRef(false)
  const onMachineRef = useRef(onMachine)
  const tapsRef = useRef([])
  const pendingLandRef = useRef(0) // otkrivanje pobednika koje čeka da istekne prozor za treći pritisak
  const machineUntilRef = useRef(0) // do kada još može da stigne treći brzi pritisak

  useEffect(() => {
    onResultRef.current = onResult
    onLandRef.current = onLand
    onMachineRef.current = onMachine
  }, [onResult, onLand, onMachine])

  useEffect(
    () => () => {
      cancelAnimationFrame(frameRef.current)
      cancelAnimationFrame(idleFrameRef.current)
      clearTimeout(timeoutRef.current)
      clearTimeout(pendingLandRef.current)
    },
    [],
  )

  // Dok se čeka SPIN, bubanj se beskonačno i polako vrti u krug.
  useEffect(() => {
    if (phase !== 'idle' || prefersReducedMotion()) return
    let last = null
    const loop = (now) => {
      if (last !== null) {
        offsetRef.current += IDLE_SPEED * Math.min(now - last, 100)
        setOffset(offsetRef.current)
      }
      last = now
      idleFrameRef.current = requestAnimationFrame(loop)
    }
    idleFrameRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(idleFrameRef.current)
  }, [phase])

  const spin = useCallback(() => {
    if (phase !== 'idle') return
    cancelAnimationFrame(idleFrameRef.current)

    const product = pickProduct(previousId)
    const reduced = prefersReducedMotion()
    const { timing, cycles } = reduced ? { timing: REDUCED_TIMING, cycles: 1 } : randomTiming()

    // Prvi indeks posle `cycles` punih krugova na kom stoji izvučeni proizvod.
    const from = offsetRef.current
    const current = Math.round(from / STEP)
    const targetSlot = PRODUCTS.indexOf(product)
    let target = current + cycles * N
    target += (((targetSlot - target) % N) + N) % N
    let to = target * STEP

    const total = timing.spin + timing.settle
    let startTime = null
    let lastTime = null
    let lastTick = current
    let stop = null // { start, from } kada korisnik zaustavi bubanj

    stopRequestedRef.current = false
    setPhase('spinning')
    setWinnerIndex(null)
    // Polug, zalet, a muzika menija dobija bubnjeve dok se bubanj vrti.
    sfx.play('spin')
    music.setIntensity(2)

    const frame = (now) => {
      startTime ??= now

      // Zaustavljanje: umesto skoka, brzo kočenje do prvog sledećeg mesta izvučenog proizvoda.
      if (stopRequestedRef.current && !stop) {
        const stopFrom = offsetRef.current
        const next = Math.floor(stopFrom / STEP) + 1
        target = next + ((((targetSlot - next) % N) + N) % N)
        to = target * STEP
        stop = { start: now, from: stopFrom }
        // Turbo spin: motor "zaurla", bubanj proleti do cilja i lupi u mesto.
        sfx.play('turbo', { duration: STOP_DURATION / 1000 })
      }

      let t
      let value
      let done
      if (stop) {
        t = Math.min(now - stop.start, STOP_DURATION)
        value = stop.from + (to - stop.from) * easeOutSpin(t / STOP_DURATION)
        done = t >= STOP_DURATION
      } else {
        t = Math.min(now - startTime, total)
        value = reelOffset(t, from, to, timing)
        done = t >= total
      }

      // Zamućenje prati brzinu bubnja.
      const velocity = lastTime === null ? 0 : Math.abs(value - offsetRef.current) / Math.max(1, now - lastTime)
      lastTime = now

      // "Klik" svaki put kada nova ikona pređe centar.
      const tick = Math.round(value / STEP)
      if (tick !== lastTick) {
        lastTick = tick
        sfx.play('tick', { speed: velocity })
      }

      offsetRef.current = value
      setOffset(value)
      setSpeed(velocity)

      if (!done) {
        frameRef.current = requestAnimationFrame(frame)
        return
      }

      setSpeed(0)
      const land = () => {
        setPhase('landed')
        setWinnerIndex(target)
        sfx.play('jackpot')
        onLandRef.current?.(product)
        timeoutRef.current = setTimeout(() => onResultRef.current(product), timing.reveal)
      }
      // Posle dva brza pritiska bubanj stane odmah (turbo), ali tema i banner čekaju
      // ostatak prozora: ako stigne i treći pritisak, pali se aparat.
      const wait = machineUntilRef.current - performance.now()
      if (wait > 0) pendingLandRef.current = setTimeout(land, wait)
      else land()
    }

    frameRef.current = requestAnimationFrame(frame)
  }, [phase, previousId])

  // SPIN (Space ili dugme) dok se bubanj vrti je turbo spin: brzo zaustavljanje na izvučenom proizvodu.
  // Tri brza pritiska (TRIPLE_WINDOW) prekidaju spin bez teme i bannera i pale slot aparat.
  const press = useCallback(() => {
    const now = performance.now()
    const taps = tapsRef.current.filter((at) => now - at < TRIPLE_WINDOW)
    taps.push(now)
    tapsRef.current = taps

    if (onMachineRef.current && taps.length >= TRIPLE_TAPS) {
      tapsRef.current = []
      cancelAnimationFrame(frameRef.current)
      clearTimeout(timeoutRef.current)
      clearTimeout(pendingLandRef.current)
      onMachineRef.current()
      return
    }

    machineUntilRef.current = onMachineRef.current && taps.length === TRIPLE_TAPS - 1 ? taps[0] + TRIPLE_WINDOW : 0

    if (phase === 'spinning') stopRequestedRef.current = true
    else spin()
  }, [phase, spin])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.code !== 'Space' || event.repeat) return
      event.preventDefault()
      press()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [press])

  const blur = Math.min(MAX_BLUR, speed * 0.9)
  const stretch = Math.min(MAX_STRETCH, speed * 0.07)
  // Izduženje po Y uz blago sužavanje po X, da logo deluje kao da se razvlači, a ne samo raste.
  const scale = stretch > 0.01 ? ` scale(${1 - stretch * 0.35}, ${1 + stretch})` : ''

  const centerIndex = Math.round(offset / STEP)
  const visible = []
  for (let k = centerIndex - 2; k <= centerIndex + 2; k++) visible.push(k)

  return (
    <div className="flex flex-col items-center gap-10">
      {/* Kabinet: neon ivica u bojama proizvoda, sijalice po obodu i strelice linije dobitka. */}
      <div
        className={`neon-frame relative grid place-items-center rounded-3xl border border-line-strong bg-panel/70 ${
          phase === 'spinning' ? 'bulbs-spinning' : phase === 'landed' ? 'bulbs-landed' : ''
        }`}
        style={{ width: CABINET_W, height: CABINET_H }}
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          {BULBS.map((bulb, i) => (
            <span
              key={i}
              className="bulb"
              style={{
                left: bulb.x,
                top: bulb.y,
                '--bulb-color': BULB_COLORS[i % BULB_COLORS.length],
                animationDelay: `calc(var(--chase, 1.6s) * ${(-i / BULB_COUNT).toFixed(3)})`,
              }}
            />
          ))}
          <span className="absolute top-1/2 left-1 size-0 -translate-y-1/2 border-y-[7px] border-l-[9px] border-y-transparent border-l-accent" />
          <span className="absolute top-1/2 right-1 size-0 -translate-y-1/2 border-y-[7px] border-r-[9px] border-y-transparent border-r-accent" />
        </div>
        <div
          className="relative overflow-hidden"
          style={{ width: ICON_SIZE * 2, height: WINDOW_HEIGHT, maskImage: FADE_MASK }}
        >
          {/* Zamućenje samo po vertikali: ikone se razvlače u pravcu kretanja, a ivice levo-desno ostaju oštre. */}
          <svg width="0" height="0" className="absolute" aria-hidden="true">
            <filter id={BLUR_FILTER_ID} x="-10%" y="-50%" width="120%" height="200%">
              <feGaussianBlur stdDeviation={`0 ${blur.toFixed(2)}`} />
            </filter>
          </svg>
          <div className="absolute inset-0" style={{ filter: blur > 0.3 ? `url(#${BLUR_FILTER_ID})` : undefined }}>
            {visible.map((k) => {
              const product = productAt(k)
              const isWinner = k === winnerIndex
              // Veći indeks je iznad centra, pa traka "pada" nadole.
              const y = CENTER + (offset - k * STEP) - ICON_SIZE / 2
              return (
                <div
                  key={k}
                  className="absolute left-1/2"
                  style={{ top: 0, marginLeft: -ICON_SIZE / 2, transform: `translateY(${y}px)${scale}` }}
                >
                  <ProductTheme
                    product={product}
                    animated={false}
                    className={`rounded-2xl transition duration-300 ease-overshoot ${isWinner ? 'scale-115 glow-accent' : ''}`}
                  >
                    <ProductLogo product={product} size={ICON_SIZE} />
                  </ProductTheme>
                </div>
              )
            })}
          </div>
        </div>
        {phase === 'landed' && <Burst sparks={20} distance={190} flatten={1} />}
      </div>
      <Button
        size="lg"
        sound={null}
        className="min-w-40"
        // Bez fokusa posle klika, da Space ne bi "kliknuo" dugme drugi put pored svog rukovaoca.
        onMouseDown={(event) => event.preventDefault()}
        onClick={press}
        disabled={phase === 'landed'}
      >
        SPIN
      </Button>
    </div>
  )
}
