import { useState } from 'react'
import { useAppStore } from '../app/store.js'
import GameShell from '../game-shell/GameShell.jsx'
import { createGameSession } from '../game-shell/createGameSession.js'

/** Pravi novu sesiju za svaku partiju i prosleđuje ishod u tok aplikacije. */
export default function GameScreen({ product, game }) {
  const [session] = useState(() =>
    createGameSession({
      onEnd: (result) => useAppStore.getState().finishGame({ gameId: game.id, ...result }),
    }),
  )

  return <GameShell session={session} game={game} product={product} />
}
