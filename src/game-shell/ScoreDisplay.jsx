import { useStore } from 'zustand'

export default function ScoreDisplay({ session }) {
  const score = useStore(session, (s) => s.score)
  const combo = useStore(session, (s) => s.combo)

  return (
    <div className="flex items-baseline gap-3 font-mono tabular-nums">
      {combo > 1 && <span className="text-sm text-accent">Combo x{combo}</span>}
      <span className="text-2xl font-bold">{score}</span>
    </div>
  )
}
