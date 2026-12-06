import { useEffect, useState } from 'react'
import { useAppStore } from '../app/store.js'
import { sfx } from '../audio/sfx.js'
import Button from '../ui/Button.jsx'
import { HomeIcon } from '../ui/icons.jsx'
import Panel from '../ui/Panel.jsx'
import ProductLogo from '../ui/ProductLogo.jsx'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Broj koji brzo "nabroji" do konačne vrednosti (ease-out), kao skor na kraju arkadne igre. */
const COUNT_UP = 1100 // ms

function useCountUp(target, duration = COUNT_UP) {
  const [value, setValue] = useState(() => (reducedMotion() ? target : 0))
  useEffect(() => {
    if (reducedMotion()) return
    let frame
    const start = performance.now()
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration)
      setValue(Math.round(target * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])
  return value
}

/*
 * Ekran sa rezultatom: samo naziv proizvoda, skor (nabrajanje) i akcije:
 * kućica vraća na bubanj, pored nje leaderboard.
 */
export default function ResultsScreen({ product, result }) {
  const goToMenu = useAppStore((s) => s.goToMenu)
  const openLeaderboard = useAppStore((s) => s.openLeaderboard)

  const score = useCountUp(result.score)
  const counted = result.score > 0 && score === result.score

  // Nabrajanje skora prate tikovi koji se penju po lestvici, sa "ding" na kraju.
  useEffect(() => {
    if (result.score > 0) sfx.play('tally', { duration: reducedMotion() ? 0.25 : COUNT_UP / 1000 })
  }, [result.score])

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-md animate-screen-in items-center p-4 md:p-8">
        <Panel neon className="flex w-full animate-pop-in flex-col items-center gap-8 md:p-8">
          <header className="flex min-w-0 items-center gap-3">
            <ProductLogo product={product} size={40} />
            <h1 className="truncate text-lg leading-tight font-semibold">{product.name}</h1>
          </header>

          <div className="relative flex flex-col items-center gap-2 text-center">
            {/* Kad nabrajanje stigne do kraja: udarni talas iz skora. */}
            {counted && <span aria-hidden="true" className="shockwave" />}
            <p className="text-xs tracking-[0.25em] text-fg-muted uppercase">Rezultat</p>
            <p
              key={counted ? 'counted' : 'score'}
              className={`score-main font-mono text-7xl font-bold tabular-nums md:text-8xl ${counted ? 'score-record' : ''}`}
            >
              <span className="glow-fill">{score}</span>
            </p>
          </div>

          <div className="grid w-full grid-cols-2 gap-3">
            <Button size="lg" onClick={goToMenu} aria-label="Početak" title="Početak" autoFocus>
              <HomeIcon width={20} height={20} />
            </Button>
            <Button variant="ghost" size="lg" onClick={openLeaderboard}>
              Leaderboard
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  )
}
