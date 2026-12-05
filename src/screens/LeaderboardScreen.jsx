import { useState } from 'react'
import { useAppStore } from '../app/store.js'
import { PRODUCTS, getProduct } from '../data/products.js'
import { getGame } from '../games/registry.js'
import { topForGame, topOverall, useLeaderboardStore } from '../features/leaderboard/store.js'
import Button from '../ui/Button.jsx'
import Panel from '../ui/Panel.jsx'
import ProductLogo from '../ui/ProductLogo.jsx'
import ProductTheme from '../ui/ProductTheme.jsx'

const MEDALS = ['bg-amber-300 text-ink', 'bg-slate-300 text-ink', 'bg-orange-400 text-ink']
const OVERALL = 'overall'

/** Svaka igra ima svoju listu (tab po proizvodu, kao editor tabovi u IDE-u), plus tab „Ukupno“. */
export default function LeaderboardScreen() {
  const goToMenu = useAppStore((s) => s.goToMenu)
  const currentProductId = useAppStore((s) => s.productId)
  const entries = useLeaderboardStore((s) => s.entries)
  const nickname = useLeaderboardStore((s) => s.nickname)

  const [tab, setTab] = useState(currentProductId ?? OVERALL)
  const product = tab === OVERALL ? null : getProduct(tab)
  const game = product ? getGame(product.gameId) : null
  const rows = product ? topForGame(entries, product.gameId) : topOverall(entries)

  return (
    <ProductTheme product={product} className="grid h-full animate-screen-in place-items-center p-8">
      <Panel className="flex w-full max-w-3xl flex-col gap-6">
        <h1 className="text-3xl font-bold tracking-tight">Leaderboard</h1>

        <div className="-mx-7 flex overflow-x-auto border-b border-line px-7" role="tablist">
          <TabButton active={tab === OVERALL} onClick={() => setTab(OVERALL)}>
            Ukupno
          </TabButton>
          {PRODUCTS.map((p) => (
            <TabButton key={p.id} active={tab === p.id} onClick={() => setTab(p.id)}>
              <ProductLogo product={p} size={16} />
              {p.name}
            </TabButton>
          ))}
        </div>

        <p className="-mt-2 text-sm text-fg-muted">
          {game ? `Najbolji rezultati u igri ${game.title} (${product.name}).` : 'Zbir najboljih rezultata igrača po svakoj igri.'}
        </p>

        {rows.length === 0 ? (
          <div className="grid place-items-center gap-1 rounded-lg border border-dashed border-line py-12 text-center">
            <p className="font-semibold">Još nema rezultata</p>
            <p className="text-sm text-fg-muted">
              {game ? `Odigraj ${game.title} i uđi na listu.` : 'Odigraj prvu partiju i uđi na listu.'}
            </p>
          </div>
        ) : (
          <ol className="flex flex-col gap-0.5 font-mono text-sm">
            {rows.map((row, index) => (
              <li
                key={`${row.nickname}-${row.date ?? index}`}
                className={`flex h-10 items-center gap-4 rounded-md px-3 transition-colors duration-100 ${
                  row.nickname === nickname ? 'bg-selection' : 'hover:bg-raised'
                }`}
              >
                <span
                  className={`grid size-6 place-items-center rounded-md text-xs font-bold ${MEDALS[index] ?? 'bg-raised text-fg-muted'}`}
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
    </ProductTheme>
  )
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`relative flex h-10 shrink-0 cursor-pointer items-center gap-2 px-3 text-[13px] whitespace-nowrap transition-colors duration-100 outline-none after:absolute after:inset-x-1 after:bottom-0 after:h-[3px] after:rounded-t-sm after:transition-colors after:duration-200 focus-visible:bg-white/[0.06] ${
        active ? 'text-fg after:bg-accent' : 'text-fg-muted after:bg-transparent hover:bg-white/[0.05] hover:text-fg'
      }`}
    >
      {children}
    </button>
  )
}
