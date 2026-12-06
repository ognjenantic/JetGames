import { useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { topForGame, useLeaderboardStore } from '../features/leaderboard/store.js'

/** Broj koji se "odvrti" do nove vrednosti (kao brojač na arkadnom kabinetu). */
function useRollingNumber(target) {
  const [shown, setShown] = useState(target)
  const shownRef = useRef(target)

  useEffect(() => {
    let frame
    const step = () => {
      const current = shownRef.current
      const diff = target - current
      // Približava se brzo, ali se svaka cifra vidi; mali ostatak se zaokruži.
      const next = Math.abs(diff) < 1 ? target : current + Math.sign(diff) * Math.max(1, Math.abs(diff) * 0.18)
      shownRef.current = next
      setShown(Math.round(next))
      if (next !== target) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target])

  return shown
}

const formatScore = (value, format) => (format === 'padded' ? String(value).padStart(6, '0') : String(value))
const formatMultiplier = (value) => `x${Number.isInteger(value) ? value : value.toFixed(1)}`

/**
 * Skor na sredini zaglavlja. Izgled zavisi od profila igre (`scoring` u registry.js):
 * format broja, natpis combo-a i combo metar (koraci do sledećeg množioca ili traka
 * koja ističe). Pored skora je rekord igre; kad se pređe, postaje "Novi rekord".
 */
export default function ScoreDisplay({ session, gameId, scoring = {} }) {
  const score = useStore(session, (s) => s.score)
  const scoreEvent = useStore(session, (s) => s.scoreEvent)
  const shown = useRollingNumber(score)
  const best = useLeaderboardStore((s) => topForGame(s.entries, gameId, 1)[0]?.score ?? 0)
  const negative = scoreEvent.points < 0
  const record = best > 0 && score > best

  return (
    <div className="flex items-center gap-4 font-mono tabular-nums">
      <div className="flex flex-col items-center leading-none">
        <span className="text-[10px] font-semibold tracking-[0.3em] text-fg-muted uppercase short:hidden">
          {scoring.scoreLabel ?? 'Score'}
        </span>
        <span
          key={scoreEvent.id}
          className={`score-main text-3xl font-extrabold lg:text-4xl short:text-2xl ${
            scoreEvent.id === 0 ? '' : negative ? 'score-main-hit' : 'score-main-punch'
          }`}
        >
          <span className="glow-fill">{formatScore(shown, scoring.format)}</span>
        </span>
        <span
          className={`mt-1 text-[10px] tracking-widest uppercase short:hidden ${record ? 'animate-pulse font-bold text-accent' : 'text-fg-unused'}`}
        >
          {record ? 'Novi rekord' : `Hi ${formatScore(best, scoring.format)}`}
        </span>
      </div>
      <ComboMeter session={session} scoring={scoring} />
    </div>
  )
}

/** Combo: natpis igre, broj, množilac i napredak (tačkice za male korake, traka za velike). */
function ComboMeter({ session, scoring }) {
  const combo = useStore(session, (s) => s.combo)
  const meter = useStore(session, (s) => s.meter)
  const multiplier = meter?.multiplier ?? 1
  const steps = scoring.steps ?? 0
  const active = combo > 1 || multiplier > 1

  return (
    <div
      className={`hidden w-28 flex-col gap-1 transition-opacity duration-300 sm:flex ${active ? 'opacity-100' : 'opacity-35'}`}
      style={{ '--combo-heat': Math.min(multiplier - 1, 2) / 2 }}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate text-[10px] font-semibold tracking-[0.2em] text-fg-muted uppercase">
          {scoring.comboLabel ?? 'Combo'}
        </span>
        <span key={combo} className={`text-sm font-bold ${combo > 1 ? 'combo-count text-fg' : 'text-fg-unused'}`}>
          {combo}
        </span>
      </div>
      <div className="flex items-center gap-2">
        {meter && (
          <span key={multiplier} className="combo-badge rounded px-1.5 py-0.5 text-[11px] font-extrabold text-ink">
            {formatMultiplier(multiplier)}
          </span>
        )}
        {meter?.timer !== undefined ? (
          <Bar value={meter.timer} urgent={meter.timer < 0.35} />
        ) : steps > 0 && steps <= 10 ? (
          <Pips steps={steps} progress={meter?.progress ?? 0} />
        ) : (
          <Bar value={meter?.progress ?? 0} />
        )}
      </div>
    </div>
  )
}

function Pips({ steps, progress }) {
  const filled = Math.round(progress * steps)
  return (
    <div className="flex flex-1 gap-0.5">
      {Array.from({ length: steps }, (_, i) => (
        <span
          key={i}
          className={`h-1.5 flex-1 rounded-full transition-colors duration-150 ${i < filled ? 'bg-accent shadow-[0_0_6px_var(--accent)]' : 'bg-line'}`}
        />
      ))}
    </div>
  )
}

function Bar({ value, urgent = false }) {
  return (
    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
      <div
        className={`h-full origin-left rounded-full ${urgent ? 'bg-danger' : 'bg-accent-gradient'}`}
        style={{ transform: `scaleX(${Math.max(0, Math.min(1, value))})` }}
      />
    </div>
  )
}
