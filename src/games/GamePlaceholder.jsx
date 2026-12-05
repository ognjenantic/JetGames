import { useStore } from 'zustand'
import Button from '../ui/Button.jsx'

/** Privremena zamena za igru: omogućava da se ceo tok aplikacije proba pre nego što igre postoje. */
export default function GamePlaceholder({ session, title }) {
  const running = useStore(session, (s) => s.status === 'running')
  const { addScore, end } = session.getState()

  return (
    <div className="flex h-full flex-col items-center justify-center gap-6">
      <p className="font-mono text-sm text-fg-muted">{`// TODO: ${title}`}</p>
      <div className="flex gap-3">
        <Button disabled={!running} onClick={() => addScore(100, '+100')}>
          +100
        </Button>
        <Button variant="ghost" disabled={!running} onClick={() => end('completed')}>
          Završi
        </Button>
      </div>
    </div>
  )
}
