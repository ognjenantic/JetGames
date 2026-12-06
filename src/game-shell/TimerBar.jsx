import { useStore } from 'zustand'

/**
 * Tajmer traka na vrhu: gradijent proizvoda sa svetlećom "glavom"; poslednjih 10 s treperi crveno.
 * Dobijeno vreme (addTime/resetTime): traka klizne do nove dužine (`timer-fill`) i bljesne (`timer-flash`).
 */
export default function TimerBar({ session }) {
  const timeLeft = useStore(session, (s) => s.timeLeft)
  const duration = useStore(session, (s) => s.duration)
  const gainId = useStore(session, (s) => s.timeGain?.id)
  const ratio = timeLeft / duration
  const urgent = timeLeft <= 10

  return (
    <div className="relative h-1.5 w-full overflow-hidden bg-raised">
      <div
        className={`timer-fill h-full origin-left ${urgent ? 'timer-urgent' : 'bg-accent-gradient'}`}
        style={{ transform: `scaleX(${ratio})` }}
      />
      {/* Glava trake se pomera zajedno sa krajem trake (translate, bez layout-a). */}
      <div
        aria-hidden="true"
        className="timer-fill pointer-events-none absolute inset-0"
        style={{ transform: `translateX(${(ratio - 1) * 100}%)` }}
      >
        <span className={`timer-head ${urgent ? 'timer-head-urgent' : ''}`} />
      </div>
      {gainId !== undefined && <span key={gainId} aria-hidden="true" className="timer-flash" />}
    </div>
  )
}

/** Preostale sekunde; poslednjih 10 s su crvene i pulsiraju. Dobijeno vreme iskače ispod njih. */
export function TimeLeft({ session }) {
  const seconds = useStore(session, (s) => Math.ceil(s.timeLeft))
  const gain = useStore(session, (s) => s.timeGain)
  const urgent = seconds <= 10

  return (
    <span className="relative">
      <span
        key={urgent ? seconds : `calm-${gain?.id ?? ''}`}
        className={`font-mono text-sm tabular-nums ${urgent ? 'animate-pop-in font-bold text-danger' : `text-fg-muted ${gain ? 'time-pulse' : ''}`}`}
      >
        {seconds}s
      </span>
      {/* Ispod sekundi; na niskom ekranu (tanko zaglavlje) levo od njih, da ne upadne u tablu. */}
      {gain && (
        <span className="pointer-events-none absolute top-full right-0 z-10 short:top-1/2 short:right-full short:mr-1.5 short:-translate-y-1/2">
          <span key={gain.id} className="time-gain block font-mono text-xs font-bold whitespace-nowrap text-accent">
            {gain.reset ? '↺ ' : ''}+{gain.seconds}s
          </span>
        </span>
      )}
    </span>
  )
}
