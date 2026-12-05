import { useAppStore } from '../app/store.js'
import Button from '../ui/Button.jsx'
import Panel from '../ui/Panel.jsx'
import ProductLogo from '../ui/ProductLogo.jsx'

/*
 * TODO: unos nadimka + submitScore, lični rekord, plasman, animacija novog rekorda,
 * prikaz result.summary (npr. spisak pogođenih prečica). Selektori su u features/leaderboard/store.js.
 */
export default function ResultsScreen({ product, game, result }) {
  const startGame = useAppStore((s) => s.startGame)
  const goToMenu = useAppStore((s) => s.goToMenu)
  const openLeaderboard = useAppStore((s) => s.openLeaderboard)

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

        <div className="w-full rounded-2xl border border-line bg-ink/50 p-5 text-left">
          <h2 className="mb-1 text-sm font-semibold text-accent">Šta si naučio</h2>
          <p className="text-sm text-fg-muted">{product.tip}</p>
        </div>

        <div className="flex w-full flex-wrap justify-center gap-3">
          <Button className="flex-1" onClick={startGame}>
            Igraj ponovo
          </Button>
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
