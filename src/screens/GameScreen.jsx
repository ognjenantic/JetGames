import { useEffect, useState } from 'react'
import { useAppStore } from '../app/store.js'
import GameShell from '../game-shell/GameShell.jsx'
import { createGameSession } from '../game-shell/createGameSession.js'

// Koliko dugo stoji natpis kraja (TIME UP! / CLEAR! / GAME OVER) pre ekrana sa rezultatom.
const END_SPLASH_MS = 1500
const REDUCED_END_SPLASH_MS = 700

/** Pravi novu sesiju za svaku partiju i prosleđuje ishod u tok aplikacije, posle natpisa kraja. */
export default function GameScreen({ product, game }) {
  const [ended, setEnded] = useState(null)
  const [session] = useState(() => createGameSession({ onEnd: setEnded, dock: game.scoring?.dock }))

  useEffect(() => {
    if (!ended) return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const timer = setTimeout(
      () => useAppStore.getState().finishGame({ gameId: game.id, ...ended }),
      reduced ? REDUCED_END_SPLASH_MS : END_SPLASH_MS,
    )
    return () => clearTimeout(timer)
  }, [ended, game.id])

  return <GameShell session={session} game={game} product={product} />
}
