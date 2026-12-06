import { useEffect, useState } from 'react'
import { useAppStore } from '../app/store.js'
import { sfx } from '../audio/sfx.js'
import { PRODUCTS, getProduct } from '../data/products.js'
import { topForGame, topOverall, useLeaderboardStore } from '../features/leaderboard/store.js'
import Button from '../ui/Button.jsx'
import Panel from '../ui/Panel.jsx'
import ProductLogo from '../ui/ProductLogo.jsx'
import ProductTheme from '../ui/ProductTheme.jsx'

// Medalje za prva tri mesta, sa sjajem u svojoj boji.
const MEDALS = [
  'bg-amber-300 text-ink shadow-[0_0_14px_var(--color-amber-300)]',
  'bg-slate-300 text-ink shadow-[0_0_12px_var(--color-slate-300)]',
  'bg-orange-400 text-ink shadow-[0_0_12px_var(--color-orange-400)]',
]
const OVERALL = 'overall'

/** Svaka igra ima svoju listu (tab po proizvodu, kao editor tabovi u IDE-u), plus tab „Ukupno“. */
export default function LeaderboardScreen() {
  const goToMenu = useAppStore((s) => s.goToMenu)
  const currentProductId = useAppStore((s) => s.productId)
  const board = useLeaderboardStore((s) => s.board)
  const status = useLeaderboardStore((s) => s.status)
  const nickname = useLeaderboardStore((s) => s.nickname)
  const refresh = useLeaderboardStore((s) => s.refresh)
  useEffect(() => {
    refresh()
  }, [refresh])

  const [tab, setTab] = useState(currentProductId ?? OVERALL)
  const product = tab === OVERALL ? null : getProduct(tab)
  const rows = product ? topForGame(board, product.gameId) : topOverall(board)
  // Prvo učitavanje bez keša: umesto „Još nema rezultata“ ide „Učitavanje…“.
  const loading = rows.length === 0 && (status === 'idle' || status === 'loading')
  const isMe = (name) => nickname !== '' && name.toLowerCase() === nickname.toLowerCase()

  return (
    <ProductTheme product={product} className="h-full animate-screen-in overflow-y-auto">
      <div className="flex min-h-full items-center justify-center px-3 py-16 sm:px-8">
        <Panel neon className="flex w-full max-w-3xl flex-col gap-5 sm:gap-6">
          <div className="flex flex-col gap-1">
            <p className="arcade-text text-[11px]">
              <span className="glow-fill">Global high scores</span>
            </p>
            <h1 className="glitch-in text-2xl font-bold tracking-tight sm:text-3xl">Leaderboard</h1>
          </div>

          <div className="-mx-5 flex overflow-x-auto overscroll-x-contain border-b [scrollbar-width:none] border-line px-5 sm:-mx-7 sm:px-7" role="tablist">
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
            {product ? `Najbolji rezultati za ${product.name}.` : 'Zbir najboljih rezultata igrača po svakoj igri.'}
          </p>

          {status === 'offline' && (
            <p role="status" className="-mt-3 text-xs text-fg-unused">
              Globalna lista trenutno nije dostupna, prikazan je poslednji poznati spisak.
            </p>
          )}

          {loading ? (
            <div className="grid place-items-center rounded-lg border border-dashed border-line py-12 text-center">
              <p className="animate-pulse text-sm text-fg-muted">Učitavanje…</p>
            </div>
          ) : rows.length === 0 ? (
            <div className="grid place-items-center gap-1 rounded-lg border border-dashed border-line py-12 text-center">
              <p className="font-semibold">Još nema rezultata</p>
              <p className="text-sm text-fg-muted">
                {product ? `Odigraj ${product.name} i uđi na listu.` : 'Odigraj prvu partiju i uđi na listu.'}
              </p>
            </div>
          ) : (
            <ol key={tab} className="flex flex-col gap-0.5 font-mono text-sm">
              {rows.map((row, index) => (
                <li
                  key={`${row.nickname}-${row.date ?? index}`}
                  style={{ animationDelay: `${index * 45}ms` }}
                  className={`row-in flex h-10 items-center gap-3 rounded-md px-2 sm:gap-4 sm:px-3 transition-colors duration-100 ${
                    isMe(row.nickname) ? 'bg-selection' : index === 0 ? 'leader-first' : 'hover:bg-raised'
                  }`}
                >
                  <span
                    className={`grid size-6 place-items-center rounded-md text-xs font-bold ${MEDALS[index] ?? 'bg-raised text-fg-muted'}`}
                  >
                    {index + 1}
                  </span>
                  <span className="flex-1 truncate font-sans font-semibold">{row.nickname}</span>
                  <span className={`font-bold text-accent tabular-nums ${index === 0 ? 'score-main text-xl' : 'text-lg'}`}>
                    {index === 0 ? <span className="glow-fill">{row.score}</span> : row.score}
                  </span>
                </li>
              ))}
            </ol>
          )}

          <Button variant="ghost" className="self-start" onClick={goToMenu}>
            Nazad
          </Button>
        </Panel>
      </div>
    </ProductTheme>
  )
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onPointerEnter={(event) => !active && event.pointerType === 'mouse' && sfx.play('hover')}
      onClick={() => {
        if (!active) sfx.play('tab')
        onClick()
      }}
      className={`relative flex h-10 shrink-0 cursor-pointer items-center gap-2 px-3 text-[13px] whitespace-nowrap transition-colors duration-100 outline-none after:absolute after:inset-x-1 after:bottom-0 after:h-[3px] after:rounded-t-sm after:transition-colors after:duration-200 focus-visible:bg-white/[0.06] ${
        active ? 'text-fg after:bg-accent' : 'text-fg-muted after:bg-transparent hover:bg-white/[0.05] hover:text-fg'
      }`}
    >
      {children}
    </button>
  )
}
