import { useStore } from 'zustand'
import Button from '../ui/Button.jsx'
import Kbd from '../ui/Kbd.jsx'

/** Dijalog pauze preko table igre: nastavak, nova partija ili izlazak u meni. */
export default function PauseOverlay({ session, onRestart, onExit }) {
  const timeLeft = useStore(session, (s) => s.timeLeft)
  const score = useStore(session, (s) => s.score)
  const { resume } = session.getState()

  return (
    <div className="absolute inset-0 z-10 grid animate-screen-in place-items-center bg-ink/70 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-title"
        className="flex w-80 animate-pop-in flex-col gap-5 rounded-xl border border-line-strong bg-panel p-6 shadow-2xl shadow-black/60"
      >
        <div className="flex items-baseline justify-between">
          <h2 id="pause-title" className="text-lg font-semibold">
            Pauza
          </h2>
          <span className="font-mono text-xs text-fg-muted tabular-nums">
            {score} poena · {Math.ceil(timeLeft)} s
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <Button autoFocus size="lg" onClick={resume}>
            Nastavi
          </Button>
          <Button variant="ghost" onClick={onRestart}>
            Počni ispočetka
          </Button>
          <Button variant="ghost" onClick={onExit}>
            Izađi u meni
          </Button>
        </div>

        <p className="flex items-center justify-center gap-2 text-xs text-fg-muted">
          <Kbd>Esc</Kbd> nastavlja igru
        </p>
      </div>
    </div>
  )
}
