import { useStore } from 'zustand'
import Button from '../ui/Button.jsx'
import AudioControls from '../ui/AudioControls.jsx'
import GraphicsToggle from '../ui/GraphicsToggle.jsx'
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
          <Button autoFocus size="lg" sound={null} onClick={resume}>
            Nastavi
          </Button>
          <Button variant="ghost" onClick={onRestart}>
            Počni ispočetka
          </Button>
          <Button variant="ghost" onClick={onExit}>
            Izađi u meni
          </Button>
        </div>

        <div className="flex items-center justify-between text-xs text-fg-muted">
          {/* Telefon nema Esc: tu je samo „Nastavi“. */}
          <p className="flex items-center gap-2 pointer-coarse:invisible">
            <Kbd>Esc</Kbd> nastavlja igru
          </p>
          <AudioControls className="-my-2 -mr-2" />
        </div>

        {/* U igri prekidač efekata nije u uglu (pokrio bi tablu), nego ovde. */}
        <GraphicsToggle className="justify-between border-line bg-transparent shadow-none" />
      </div>
    </div>
  )
}
