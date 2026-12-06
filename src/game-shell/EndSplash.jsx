import { useStore } from 'zustand'
import Burst from '../ui/Burst.jsx'

// Zvuk kraja pušta useGameAudio; ovde je samo slika.
const TITLES = {
  timeout: { title: 'Time up!', danger: false },
  completed: { title: 'Clear!', danger: false },
  failed: { title: 'Game over', danger: true },
}

/** Arkadni natpis preko table kad se partija završi, pre ekrana sa rezultatom. */
export default function EndSplash({ session }) {
  const reason = useStore(session, (s) => s.reason)
  const score = useStore(session, (s) => s.score)
  const { title, danger } = TITLES[reason] ?? TITLES.timeout

  return (
    <div className="absolute inset-0 z-10 grid place-items-center overflow-hidden rounded-xl bg-ink/55 backdrop-blur-[2px]">
      <span aria-hidden="true" className="screen-flash" />
      <div className={`end-splash relative ${danger ? 'end-splash-danger' : ''}`}>
        {!danger && <Burst sparks={24} distance={260} />}
        <span className="end-splash-title">
          <span className="glow-fill">{title}</span>
        </span>
        <span className="font-mono text-sm tracking-[0.3em] text-fg-muted uppercase">
          Score <span className="font-bold text-fg tabular-nums">{score}</span>
        </span>
      </div>
    </div>
  )
}
