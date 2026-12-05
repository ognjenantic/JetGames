import { useState } from 'react'
import { useAppStore } from '../app/store.js'
import { personalBest, rankFor, useLeaderboardStore } from '../features/leaderboard/store.js'
import Button from '../ui/Button.jsx'
import Panel from '../ui/Panel.jsx'
import ProductLogo from '../ui/ProductLogo.jsx'

/*
 * Unos nadimka i slanje rezultata na listu ove igre, lični rekord i plasman.
 * TODO: prikaz result.summary (npr. spisak pogođenih prečica).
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
  const [saved, setSaved] = useState(null) // { nickname, rank, isRecord }

  const gameId = result.gameId ?? game.id
  const trimmed = name.trim()

  const onSubmit = (e) => {
    e.preventDefault()
    if (!trimmed || saved) return
    const previousBest = personalBest(before, gameId, trimmed)
    submitScore(gameId, trimmed, result.score)
    setSaved({
      nickname: trimmed,
      rank: rankFor(before, gameId, result.score),
      isRecord: result.score > previousBest,
    })
  }

  return (
    <div className="grid h-full animate-screen-in place-items-center p-8">
      <Panel glow className="flex w-full max-w-xl animate-pop-in flex-col items-center gap-7 text-center">
        <div className="flex items-center gap-3">
          <ProductLogo product={product} size={36} />
          <h1 className="text-sm font-semibold tracking-[0.25em] text-fg-muted uppercase">{game.title}</h1>
        </div>

        <div className="flex flex-col items-center gap-1">
          <p className="text-xs tracking-[0.25em] text-fg-muted uppercase">Rezultat</p>
          <p className="text-accent-gradient font-mono text-8xl font-bold tabular-nums">{result.score}</p>
        </div>

        {saved ? (
          <p className="text-sm text-fg-muted">
            {saved.isRecord && <span className="font-semibold text-accent">Novi lični rekord! </span>}
            {saved.nickname} je #{saved.rank} u igri {game.title}.
          </p>
        ) : (
          <form onSubmit={onSubmit} className="flex w-full gap-3">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={16}
              placeholder="Nadimak"
              aria-label="Nadimak"
              className="h-9 min-w-0 flex-1 rounded-lg border border-control bg-ink px-3 text-[13px] outline-none transition-colors duration-100 placeholder:text-fg-unused focus:border-primary focus:ring-1 focus:ring-primary"
            />
            <Button type="submit" disabled={!trimmed}>
              Sačuvaj
            </Button>
          </form>
        )}

        <div className="w-full rounded-lg border border-line bg-ink p-5 text-left">
          <h2 className="mb-1 text-sm font-semibold text-accent">Šta si naučio</h2>
          <p className="text-sm text-fg-muted">{product.tip}</p>
        </div>

        <div className="flex w-full flex-wrap justify-center gap-3">
          <Button size="lg" className="flex-1" onClick={startGame}>
            Igraj ponovo
          </Button>
          <Button variant="ghost" size="lg" onClick={goToMenu}>
            Spin ponovo
          </Button>
          <Button variant="ghost" size="lg" onClick={openLeaderboard}>
            Leaderboard
          </Button>
        </div>
      </Panel>
    </div>
  )
}
