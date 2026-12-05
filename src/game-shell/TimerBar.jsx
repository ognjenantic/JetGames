import { useStore } from 'zustand'

export default function TimerBar({ session }) {
  const timeLeft = useStore(session, (s) => s.timeLeft)
  const duration = useStore(session, (s) => s.duration)

  return (
    <div className="relative h-1.5 w-full bg-raised">
      <div
        className="bg-accent-gradient h-full origin-left"
        style={{ transform: `scaleX(${timeLeft / duration})` }}
      />
      <span className="absolute top-3 left-1/2 -translate-x-1/2 font-mono text-sm text-fg-muted tabular-nums">
        {Math.ceil(timeLeft)}s
      </span>
    </div>
  )
}
