import { useAppStore } from '../app/store.js'
import { topOverall, useLeaderboardStore } from '../features/leaderboard/store.js'
import Button from '../ui/Button.jsx'
import Panel from '../ui/Panel.jsx'

const MEDALS = ['bg-amber-300 text-ink', 'bg-slate-300 text-ink', 'bg-orange-400 text-ink']

/** TODO: tabovi po igrama (topForGame) pored ukupne liste, isticanje trenutnog igrača. */
export default function LeaderboardScreen() {
  const goToMenu = useAppStore((s) => s.goToMenu)
  const entries = useLeaderboardStore((s) => s.entries)
  const rows = topOverall(entries)

  return (
    <div className="grid h-full animate-screen-in place-items-center p-8">
      <Panel className="flex w-full max-w-xl flex-col gap-6">
        <h1 className="text-3xl font-bold tracking-tight">Leaderboard</h1>
        {rows.length === 0 ? (
          <div className="grid place-items-center gap-1 rounded-2xl border border-dashed border-line py-12 text-center">
            <p className="font-semibold">Još nema rezultata</p>
            <p className="text-sm text-fg-muted">Odigraj prvu partiju i uđi na listu.</p>
          </div>
        ) : (
          <ol className="flex flex-col gap-2 font-mono text-sm">
            {rows.map((row, index) => (
              <li
                key={row.nickname}
                className="flex items-center gap-4 rounded-xl border border-line bg-ink/40 px-4 py-3 transition duration-200 ease-out-soft hover:border-accent"
              >
                <span
                  className={`grid size-7 place-items-center rounded-full text-xs font-bold ${MEDALS[index] ?? 'bg-raised text-fg-muted'}`}
                >
                  {index + 1}
                </span>
                <span className="flex-1 truncate font-sans font-semibold">{row.nickname}</span>
                <span className="text-lg font-bold text-accent tabular-nums">{row.score}</span>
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
