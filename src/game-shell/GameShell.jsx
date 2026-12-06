import { Suspense, useEffect } from 'react'
import { useStore } from 'zustand'
import { useAppStore } from '../app/store.js'
import AudioControls from '../ui/AudioControls.jsx'
import IconButton from '../ui/IconButton.jsx'
import { PauseIcon } from '../ui/icons.jsx'
import BoardFrame from './BoardFrame.jsx'
import Countdown from './Countdown.jsx'
import EndSplash from './EndSplash.jsx'
import EventDock from './EventDock.jsx'
import PauseOverlay from './PauseOverlay.jsx'
import ScoreDisplay from './ScoreDisplay.jsx'
import ScorePopups from './ScorePopups.jsx'
import TimerBar, { TimeLeft } from './TimerBar.jsx'
import { useGameAudio } from './useGameAudio.js'

/** Zajednički okvir svake mini igre: tajmer, skor, oznake, odbrojavanje, pauza i glavni sat. */
export default function GameShell({ session, game, product }) {
  const status = useStore(session, (s) => s.status)
  const startGame = useAppStore((s) => s.startGame)
  const goToMenu = useAppStore((s) => s.goToMenu)
  const Game = game.Component
  useGameAudio(session)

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
  // da igra ne bi Esc shvatila kao svoj taster.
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
      {/* Nizak ekran (telefon položeno): tanko zaglavlje, da tabli ostane što više visine. */}
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-1.5 sm:gap-4 sm:px-4 sm:py-2 md:px-6 lg:px-8 lg:py-3 short:py-0.5">
        <h1 className="truncate text-sm font-semibold sm:text-base lg:text-lg">{product.name}</h1>
        <ScoreDisplay session={session} gameId={game.id} scoring={game.scoring} />
        <div className="flex items-center justify-end gap-2 sm:gap-4">
          <TimeLeft session={session} />
          <div className="flex items-center gap-0.5">
            <AudioControls className="hidden sm:flex" />
            <IconButton
              label="Pauza (Esc)"
              sound={null}
              disabled={status !== 'running'}
              // Bez fokusa posle klika, da Space u igri ne bi ponovo "kliknuo" dugme.
              onMouseDown={(event) => event.preventDefault()}
              onClick={session.getState().pause}
              className="disabled:pointer-events-none disabled:opacity-40"
            >
              <PauseIcon />
            </IconButton>
          </div>
        </div>
      </header>
      <main className="relative min-h-0 flex-1 px-2 pb-2 sm:px-3 sm:pb-3 md:px-6 md:pb-6 lg:px-8 lg:pb-8 short:px-2 short:pb-2">
        <BoardFrame session={session}>
          <Suspense fallback={null}>
            <Game session={session} product={product} />
          </Suspense>
          <ScorePopups session={session} variant={game.scoring?.popup} />
          <EventDock session={session} variant={game.scoring?.popup} inset={game.scoring?.dockInset} />
          {status === 'ended' && <EndSplash session={session} />}
        </BoardFrame>
        {status === 'countdown' && <Countdown onDone={session.getState().start} />}
        {status === 'paused' && <PauseOverlay session={session} onRestart={startGame} onExit={goToMenu} />}
      </main>
    </div>
  )
}
