import { useStore } from 'zustand'

/** Tajmer traka na vrhu: gradijent proizvoda sa svetlećom "glavom"; poslednjih 10 s treperi crveno. */
export default function TimerBar({ session }) {
  const timeLeft = useStore(session, (s) => s.timeLeft)
  const duration = useStore(session, (s) => s.duration)
  const ratio = timeLeft / duration
  const urgent = timeLeft <= 10

  return (
    <div className="relative h-1.5 w-full overflow-hidden bg-raised">
      <div
        className={`h-full origin-left ${urgent ? 'timer-urgent' : 'bg-accent-gradient'}`}
        style={{ transform: `scaleX(${ratio})` }}
      />
      {/* Glava trake se pomera zajedno sa krajem trake (translate, bez layout-a). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ transform: `translateX(${(ratio - 1) * 100}%)` }}
      >
        <span className={`timer-head ${urgent ? 'timer-head-urgent' : ''}`} />
      </div>
    </div>
  )
}

/** Preostale sekunde; poslednjih 10 s su crvene i pulsiraju. */
export function TimeLeft({ session }) {
  const seconds = useStore(session, (s) => Math.ceil(s.timeLeft))
  const urgent = seconds <= 10

  return (
    <span
      key={urgent ? seconds : 'calm'}
      className={`font-mono text-sm tabular-nums ${urgent ? 'animate-pop-in font-bold text-danger' : 'text-fg-muted'}`}
    >
      {seconds}s
    </span>
  )
}
