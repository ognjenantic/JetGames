import { useAppStore } from '../app/store.js'
import { topOverall, useLeaderboardStore } from '../features/leaderboard/store.js'
import Button from '../ui/Button.jsx'
import Panel from '../ui/Panel.jsx'

/** TODO: tabovi po igrama (topForGame) pored ukupne liste, isticanje trenutnog igrača. */
export default function LeaderboardScreen() {
  const goToMenu = useAppStore((s) => s.goToMenu)
  const entries = useLeaderboardStore((s) => s.entries)
  const rows = topOverall(entries)

  return (
    <div className="grid h-full place-items-center p-8">
      <Panel className="flex w-full max-w-xl flex-col gap-6">
        <h1 className="text-2xl font-bold">Leaderboard</h1>
        {rows.length === 0 ? (
          <p className="text-sm text-fg-muted">Još nema rezultata.</p>
        ) : (
          <ol className="flex flex-col gap-2 font-mono text-sm">
            {rows.map((row, index) => (
              <li key={row.nickname} className="flex justify-between">
                <span>
                  {index + 1}. {row.nickname}
                </span>
                <span className="tabular-nums">{row.score}</span>
              </li>
            ))}
          </ol>
        )}
        <Button variant="ghost" className="self-start" onClick={goToMenu}>
          Nazad
        </Button>
      </Panel>
    </div>
  )
}
