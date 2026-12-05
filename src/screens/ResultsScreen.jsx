import { Suspense, useEffect, useState } from 'react'
import { useAppStore } from '../app/store.js'
import { sfx } from '../audio/sfx.js'
import { personalBest, rankFor, useLeaderboardStore } from '../features/leaderboard/store.js'
import Burst from '../ui/Burst.jsx'
import Button from '../ui/Button.jsx'
import { BulbIcon, RetryIcon } from '../ui/icons.jsx'
import Panel from '../ui/Panel.jsx'
import ProductLogo from '../ui/ProductLogo.jsx'

const REASON = {
  timeout: { text: 'Vreme je isteklo', className: 'border-line text-fg-muted' },
  completed: { text: 'Sve rešeno', className: 'border-accent/60 text-accent' },
  failed: { text: 'Kraj igre', className: 'border-danger/50 text-danger' },
}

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
 * Ekran sa rezultatom: levo skor (nabrajanje), razlog kraja, plasman, lični rekord
 * i unos nadimka; desno summary igre (games/<igra>/Summary.jsx) i savet proizvoda.
 */
export default function ResultsScreen({ product, game, result }) {
  const startGame = useAppStore((s) => s.startGame)
  const goToMenu = useAppStore((s) => s.goToMenu)
  const openLeaderboard = useAppStore((s) => s.openLeaderboard)

  const savedNickname = useLeaderboardStore((s) => s.nickname)
  const submitScore = useLeaderboardStore((s) => s.submitScore)
  const [name, setName] = useState(savedNickname)
  // Stanje liste pre slanja: odatle se računaju plasman i lični rekord.
  const [before] = useState(() => useLeaderboardStore.getState().entries)
  const [saved, setSaved] = useState(null) // { nickname, rank, isRecord, previousBest }

  const gameId = result.gameId ?? game.id
  const trimmed = name.trim()
  const score = useCountUp(result.score)
  const counted = result.score > 0 && score === result.score
  const rank = rankFor(before, gameId, result.score)
  const best = trimmed ? personalBest(before, gameId, trimmed) : 0
  const reason = REASON[result.reason] ?? REASON.timeout
  const Summary = game.Summary

  // Nabrajanje skora prate tikovi koji se penju po lestvici, sa "ding" na kraju.
  useEffect(() => {
    if (result.score > 0) sfx.play('tally', { duration: reducedMotion() ? 0.25 : COUNT_UP / 1000 })
  }, [result.score])

  const onSubmit = (e) => {
    e.preventDefault()
    if (!trimmed || saved) return
    const isRecord = result.score > best
    submitScore(gameId, trimmed, result.score)
    setSaved({ nickname: trimmed, rank, isRecord, previousBest: best })
    sfx.play(isRecord ? 'record' : 'save')
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-6xl animate-screen-in items-center p-4 md:p-8">
        <Panel
          neon
          className="grid w-full animate-pop-in gap-8 md:p-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-0"
        >
          {/* Levo: skor i čuvanje rezultata. */}
          <div className="flex flex-col gap-7 lg:pr-8">
            <header className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <ProductLogo product={product} size={40} />
                <div className="flex min-w-0 flex-col">
                  <h1 className="truncate text-lg leading-tight font-semibold">{game.title}</h1>
                  <span className="text-xs text-fg-muted">{product.name}</span>
                </div>
              </div>
              <span className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-xs ${reason.className}`}>
                {reason.text}
                {result.reason === 'completed' && result.timeLeft > 0 && ` · ${Math.ceil(result.timeLeft)}s ranije`}
              </span>
            </header>

            <div className="relative flex flex-col items-center gap-2 py-2 text-center">
              {saved?.isRecord && <Burst />}
              {/* Kad nabrajanje stigne do kraja: udarni talas iz skora. */}
              {counted && !saved?.isRecord && <span aria-hidden="true" className="shockwave" />}
              {saved?.isRecord ? (
                <p className="arcade-text blink-arcade text-xs">New high score</p>
              ) : (
                <p className="text-xs tracking-[0.25em] text-fg-muted uppercase">Rezultat</p>
              )}
              <p
                key={saved?.isRecord ? 'record' : counted ? 'counted' : 'score'}
                className={`score-main font-mono text-7xl font-bold tabular-nums md:text-8xl ${saved?.isRecord || counted ? 'score-record' : ''}`}
              >
                {score}
              </p>
              <ScoreNote saved={saved} rank={rank} best={best} score={result.score} hasName={Boolean(trimmed)} />
            </div>

            {saved ? (
              <p className="animate-pop-in rounded-lg border border-line bg-ink px-4 py-3 text-center text-sm text-fg-muted">
                Sačuvano: <span className="font-semibold text-fg">{saved.nickname}</span> je{' '}
                <span className="font-mono text-accent">#{saved.rank}</span> u igri {game.title}.
              </p>
            ) : (
              <form onSubmit={onSubmit} className="flex w-full gap-3">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key.length === 1 || e.key === 'Backspace') sfx.play('type')
                  }}
                  maxLength={16}
                  placeholder="Nadimak"
                  aria-label="Nadimak"
                  autoFocus
                  className="h-11 min-w-0 flex-1 rounded-lg border border-control bg-ink px-3.5 text-sm outline-none transition-colors duration-100 placeholder:text-fg-unused focus:border-primary focus:ring-1 focus:ring-primary"
                />
                <Button type="submit" size="lg" variant="ghost" sound={null} disabled={!trimmed}>
                  Sačuvaj
                </Button>
              </form>
            )}

            <div className="mt-auto flex flex-col gap-3">
              <Button size="lg" className="w-full" onClick={startGame}>
                Igraj ponovo
              </Button>
              <div className="grid grid-cols-2 gap-3">
                <Button variant="ghost" size="lg" onClick={goToMenu} aria-label="Spin ponovo" title="Spin ponovo">
                  <RetryIcon width={20} height={20} />
                </Button>
                <Button variant="ghost" size="lg" onClick={openLeaderboard}>
                  Leaderboard
                </Button>
              </div>
            </div>
          </div>

          {/* Desno: šta se desilo u partiji i šta se naučilo. */}
          <div className="flex min-w-0 flex-col gap-5 border-t border-line pt-8 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
            {Summary && (
              <Suspense fallback={<div className="h-40 animate-pulse rounded-lg bg-ink" />}>
                <Summary summary={result.summary} />
              </Suspense>
            )}
            <div className="mt-auto flex gap-3 rounded-lg border border-accent/30 bg-accent/5 p-4">
              <BulbIcon className="mt-px shrink-0 text-accent" />
              <div className="flex flex-col gap-1">
                <h2 className="text-sm font-semibold text-fg">Savet za {product.name}</h2>
                <p className="text-sm text-fg-muted">{product.tip}</p>
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  )
}

/** Red ispod skora: plasman i lični rekord pre čuvanja, značka posle novog rekorda. */
function ScoreNote({ saved, rank, best, score, hasName }) {
  if (saved?.isRecord) {
    return (
      <span className="record-badge mt-1 rounded-full px-3.5 py-1 text-sm font-bold text-ink">
        Novi lični rekord!
        {saved.previousBest > 0 && <span className="font-mono font-semibold"> +{score - saved.previousBest}</span>}
      </span>
    )
  }
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-fg-muted">
      <span>
        Plasman <span className={`font-mono ${rank <= 3 ? 'text-accent' : 'text-fg'}`}>#{rank}</span>
      </span>
      {hasName && best > 0 && (
        <>
          <span className="text-fg-unused">·</span>
          <span>
            Lični rekord <span className="font-mono text-fg">{best}</span>
            {!saved && score > best && <span className="ml-1.5 text-accent">(oboren!)</span>}
          </span>
        </>
      )}
    </p>
  )
}
