import { useEffect, useRef, useState } from 'react'
import { useAppStore } from '../app/store.js'
import { sfx } from '../audio/sfx.js'
import { NICKNAME_MAX, scoreError } from '../features/leaderboard/rules.js'
import { useLeaderboardStore } from '../features/leaderboard/store.js'
import { useWalletStore } from '../features/wallet/store.js'
import Button from '../ui/Button.jsx'
import { TOUCH_QUERY, useMediaQuery } from '../ui/useMediaQuery.js'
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
 * Upis na globalnu listu: nadimak (popunjen zapamćenim) + „Sačuvaj“ (i Enter).
 * Posle upisa umesto forme stoji plasman. Na dodir se tastatura ne otvara sama.
 */
function SaveScore({ gameId, score, onSaved }) {
  const touch = useMediaQuery(TOUCH_QUERY)
  const remembered = useLeaderboardStore((s) => s.nickname)
  const submitScore = useLeaderboardStore((s) => s.submitScore)
  const [nickname, setNickname] = useState(remembered)
  const [state, setState] = useState({ phase: 'edit', error: null, saved: null }) // edit | saving | saved

  const save = async (event) => {
    event.preventDefault()
    if (state.phase !== 'edit') return
    setState({ phase: 'saving', error: null, saved: null })
    try {
      const saved = await submitScore(gameId, nickname, score)
      const record = saved.rank === 1 && saved.best === score
      sfx.play(record ? 'record' : 'save')
      setState({ phase: 'saved', error: null, saved: { ...saved, record } })
      if (!touch) onSaved?.()
    } catch (error) {
      sfx.play('error')
      setState({ phase: 'edit', error: error.message, saved: null })
    }
  }

  if (state.phase === 'saved') {
    const { rank, best, record } = state.saved
    return (
      <div role="status" className="flex animate-pop-in flex-col items-center gap-1 text-center">
        <p className="flex items-baseline gap-2">
          <span className="score-main font-mono text-2xl font-bold tabular-nums" style={{ minWidth: 0 }}>
            <span className="glow-fill">#{rank}</span>
          </span>
          <span className="text-base font-semibold text-fg">na globalnoj listi</span>
        </p>
        {record ? (
          <p className="arcade-text blink-arcade text-[11px]">
            <span className="glow-fill">Novi rekord</span>
          </p>
        ) : (
          best > score && <p className="text-xs text-fg-muted">Tvoj najbolji rezultat: <span className="font-mono">{best}</span></p>
        )}
      </div>
    )
  }

  const saving = state.phase === 'saving'
  return (
    <form className="flex w-full flex-col gap-2" onSubmit={save} noValidate>
      <label htmlFor="nickname" className="text-xs tracking-[0.2em] text-fg-muted uppercase">
        Nadimak za globalnu listu
      </label>
      <div className="flex gap-2">
        <input
          id="nickname"
          value={nickname}
          onChange={(event) => {
            if (event.target.value.length > nickname.length) sfx.play('type')
            setNickname(event.target.value)
            if (state.error) setState((s) => ({ ...s, error: null }))
          }}
          maxLength={NICKNAME_MAX}
          autoFocus={!touch}
          autoComplete="nickname"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          disabled={saving}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? 'nickname-error' : undefined}
          placeholder="npr. kotlin_ninja"
          className={`h-11 min-w-0 flex-1 rounded-lg border bg-ink px-3 font-mono text-base text-fg outline-none transition-colors duration-100 placeholder:text-fg-unused focus:border-primary focus:ring-1 focus:ring-primary disabled:text-fg-muted ${
            state.error ? 'border-danger' : 'border-control'
          }`}
        />
        <Button type="submit" size="lg" sound={null} disabled={saving || nickname.trim() === ''} className="px-5">
          {saving ? 'Čuvam…' : 'Sačuvaj'}
        </Button>
      </div>
      {state.error && (
        <p id="nickname-error" role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
    </form>
  )
}

/*
 * Ekran sa rezultatom: naziv proizvoda, skor (nabrajanje), upis nadimka na globalnu listu i akcije:
 * kućica vraća na bubanj, pored nje leaderboard.
 */
export default function ResultsScreen({ product, result }) {
  const goToMenu = useAppStore((s) => s.goToMenu)
  const openLeaderboard = useAppStore((s) => s.openLeaderboard)
  const balance = useWalletStore((s) => s.balance)

  const gameId = result.gameId ?? product.gameId
  const canSubmit = result.score > 0 && scoreError(gameId, result.score) === null
  const homeRef = useRef(null)

  const score = useCountUp(result.score)
  const counted = result.score > 0 && score === result.score

  // Nabrajanje skora prate tikovi koji se penju po lestvici, sa "ding" na kraju.
  useEffect(() => {
    if (result.score > 0) sfx.play('tally', { duration: reducedMotion() ? 0.25 : COUNT_UP / 1000 })
  }, [result.score])

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-md animate-screen-in items-center p-4 md:p-8 short:py-3">
        <Panel neon className="flex w-full animate-pop-in flex-col items-center gap-8 md:p-8 short:gap-4 short:py-4">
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
              className={`score-main font-mono text-7xl font-bold tabular-nums md:text-8xl short:text-5xl ${counted ? 'score-record' : ''}`}
            >
              <span className="glow-fill">{score}</span>
            </p>
            {/* Skor partije je već dodat na saldo za slot aparat (finishGame). */}
            {result.score > 0 && (
              <p className="font-mono text-xs text-fg-muted">
                +{result.score} na saldo slota · <span className="text-fg tabular-nums">{balance}</span>
              </p>
            )}
          </div>

          {canSubmit && <SaveScore gameId={gameId} score={result.score} onSaved={() => homeRef.current?.focus()} />}

          <div className="grid w-full grid-cols-2 gap-3">
            <Button
              ref={homeRef}
              variant={canSubmit ? 'ghost' : 'primary'}
              size="lg"
              onClick={goToMenu}
              aria-label="Početak"
              title="Početak"
              // Dok je forma prikazana fokus je u polju za nadimak (samo uz miš i tastaturu).
              autoFocus={!canSubmit}
            >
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
