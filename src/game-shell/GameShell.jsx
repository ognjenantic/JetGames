import { Suspense, useEffect } from 'react'
import { useStore } from 'zustand'
import Countdown from './Countdown.jsx'
import ScoreDisplay from './ScoreDisplay.jsx'
import ScorePopups from './ScorePopups.jsx'
import TimerBar from './TimerBar.jsx'

/** Zajednički okvir svake mini igre: tajmer, skor, oznake, odbrojavanje i glavni sat. */
export default function GameShell({ session, game, product }) {
  const status = useStore(session, (s) => s.status)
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

  return (
    <div className="flex h-full flex-col">
      <TimerBar session={session} />
      <header className="flex items-center justify-between px-8 py-4">
        <h1 className="text-lg font-semibold">{game.title}</h1>
        <ScoreDisplay session={session} />
      </header>
      <main className="relative min-h-0 flex-1 px-8 pb-8">
        <div className="h-full overflow-hidden rounded-2xl border border-line bg-panel">
          <Suspense fallback={null}>
            <Game session={session} product={product} />
          </Suspense>
        </div>
        <ScorePopups session={session} />
        {status === 'countdown' && <Countdown onDone={session.getState().start} />}
      </main>
    </div>
  )
}
