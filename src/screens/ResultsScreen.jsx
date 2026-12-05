import { useAppStore } from '../app/store.js'
import Button from '../ui/Button.jsx'
import Panel from '../ui/Panel.jsx'

/*
 * TODO: unos nadimka + submitScore, lični rekord, plasman, animacija novog rekorda,
 * prikaz result.summary (npr. spisak pogođenih prečica). Selektori su u features/leaderboard/store.js.
 */
export default function ResultsScreen({ product, game, result }) {
  const startGame = useAppStore((s) => s.startGame)
  const goToMenu = useAppStore((s) => s.goToMenu)
  const openLeaderboard = useAppStore((s) => s.openLeaderboard)

  return (
    <div className="grid h-full place-items-center p-8">
      <Panel glow className="flex w-full max-w-xl animate-pop-in flex-col gap-6">
        <h1 className="text-sm font-semibold tracking-widest text-fg-muted uppercase">
          {game.title}
        </h1>
        <p className="font-mono text-6xl font-bold text-accent tabular-nums">{result.score}</p>

        <div className="rounded-xl border border-line bg-raised p-4">
          <h2 className="mb-1 text-sm font-semibold">Šta si naučio</h2>
          <p className="text-sm text-fg-muted">{product.tip}</p>
        </div>

        <div className="flex gap-3">
          <Button onClick={startGame}>Igraj ponovo</Button>
          <Button variant="ghost" onClick={goToMenu}>
            Spin ponovo
          </Button>
          <Button variant="ghost" onClick={openLeaderboard}>
            Leaderboard
          </Button>
        </div>
      </Panel>
    </div>
  )
}
