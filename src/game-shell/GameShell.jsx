import { Suspense, useEffect } from 'react'
import { useStore } from 'zustand'
import { useAppStore } from '../app/store.js'
import IconButton from '../ui/IconButton.jsx'
import { PauseIcon } from '../ui/icons.jsx'
import Countdown from './Countdown.jsx'
import PauseOverlay from './PauseOverlay.jsx'
import ScoreDisplay from './ScoreDisplay.jsx'
import ScorePopups from './ScorePopups.jsx'
import TimerBar from './TimerBar.jsx'

/** Zajednički okvir svake mini igre: tajmer, skor, oznake, odbrojavanje, pauza i glavni sat. */
export default function GameShell({ session, game, product }) {
  const status = useStore(session, (s) => s.status)
  const startGame = useAppStore((s) => s.startGame)
  const goToMenu = useAppStore((s) => s.goToMenu)
  const Game = game.Component

  useEffect(() => {
    let frame
    let last = performance.now()
    const loop = (now) => {
      // Ograničenje dt-a: tab u pozadini ne sme da "pojede" ostatak vremena odjednom.
      session.getState().tick(Math.min((now - last) / 1000, 0.1))
      last = now
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [session])

  // Esc pauzira i nastavlja. Sluša se u capture fazi i ne prosleđuje dalje,
  // da igra ne bi Esc shvatila kao svoj taster (npr. pogrešnu prečicu u Shortcut Hero-u).
  // Igra se pauzira i kada prozor izgubi fokus ili se tab sakrije.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      const { status: current, pause, resume } = session.getState()
      if (current !== 'running' && current !== 'paused') return
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) (current === 'running' ? pause : resume)()
    }
    const onHide = () => session.getState().pause()
    const onVisibility = () => document.hidden && onHide()

    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('blur', onHide)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('blur', onHide)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [session])

  return (
    <div className="flex h-full flex-col">
      <TimerBar session={session} />
      <header className="flex items-center justify-between gap-4 px-4 py-3 md:px-6 lg:px-8 lg:py-4">
        <h1 className="truncate text-base font-semibold lg:text-lg">{game.title}</h1>
        <div className="flex shrink-0 items-center gap-4">
          <ScoreDisplay session={session} />
          <IconButton
            label="Pauza (Esc)"
            disabled={status !== 'running'}
            // Bez fokusa posle klika, da Space u igri ne bi ponovo "kliknuo" dugme.
            onMouseDown={(event) => event.preventDefault()}
            onClick={session.getState().pause}
            className="disabled:pointer-events-none disabled:opacity-40"
          >
            <PauseIcon />
          </IconButton>
        </div>
      </header>
      <main className="relative min-h-0 flex-1 px-3 pb-3 md:px-6 md:pb-6 lg:px-8 lg:pb-8">
        <div className="h-full overflow-hidden rounded-xl border border-line-strong bg-panel">
          <Suspense fallback={null}>
            <Game session={session} product={product} />
          </Suspense>
        </div>
        <ScorePopups session={session} />
        {status === 'countdown' && <Countdown onDone={session.getState().start} />}
        {status === 'paused' && <PauseOverlay session={session} onRestart={startGame} onExit={goToMenu} />}
      </main>
    </div>
  )
}
