import { useCallback, useEffect, useRef, useState } from 'react'
import { sfx } from '../../audio/sfx.js'
import { PRODUCTS } from '../../data/products.js'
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
const MAX_BLUR = 7 // px, samo vertikalno (motion blur u pravcu okretanja)
const BLUR_FILTER_ID = 'slot-reel-motion-blur'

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
export default function SlotReel({ previousId, onLand, onResult }) {
  const startIndex = Math.max(0, PRODUCTS.findIndex((product) => product.id === previousId))

  const [offset, setOffset] = useState(startIndex * STEP)
  const [blur, setBlur] = useState(0)
  const [phase, setPhase] = useState('idle') // 'idle' | 'spinning' | 'landed'
  const [winnerIndex, setWinnerIndex] = useState(null)

  const offsetRef = useRef(offset)
  const frameRef = useRef(0)
  const idleFrameRef = useRef(0)
  const timeoutRef = useRef(0)
  const onResultRef = useRef(onResult)
  const onLandRef = useRef(onLand)
  const stopRequestedRef = useRef(false)

  useEffect(() => {
    onResultRef.current = onResult
    onLandRef.current = onLand
  }, [onResult, onLand])

  useEffect(
    () => () => {
      cancelAnimationFrame(frameRef.current)
      cancelAnimationFrame(idleFrameRef.current)
      clearTimeout(timeoutRef.current)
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

    const frame = (now) => {
      startTime ??= now

      // Zaustavljanje: umesto skoka, brzo kočenje do prvog sledećeg mesta izvučenog proizvoda.
      if (stopRequestedRef.current && !stop) {
        const stopFrom = offsetRef.current
        const next = Math.floor(stopFrom / STEP) + 1
        target = next + ((((targetSlot - next) % N) + N) % N)
        to = target * STEP
        stop = { start: now, from: stopFrom }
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
        sfx.play('tick')
      }

      offsetRef.current = value
      setOffset(value)
      setBlur(Math.min(MAX_BLUR, velocity * 2))

      if (!done) {
        frameRef.current = requestAnimationFrame(frame)
        return
      }

      setBlur(0)
      setPhase('landed')
      setWinnerIndex(target)
      sfx.play('win')
      onLandRef.current?.(product)
      timeoutRef.current = setTimeout(() => onResultRef.current(product), timing.reveal)
    }

    frameRef.current = requestAnimationFrame(frame)
  }, [phase, previousId])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.code !== 'Space' || event.repeat) return
      event.preventDefault()
      if (phase === 'spinning') stopRequestedRef.current = true
      else spin()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [spin, phase])

  const centerIndex = Math.round(offset / STEP)
  const visible = []
  for (let k = centerIndex - 2; k <= centerIndex + 2; k++) visible.push(k)

  return (
    <div className="flex flex-col items-center gap-10">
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
                style={{ top: 0, marginLeft: -ICON_SIZE / 2, transform: `translateY(${y}px)` }}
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
      <Button size="lg" className="min-w-40" onClick={spin} disabled={phase !== 'idle'}>
        SPIN
      </Button>
    </div>
  )
}
