import { useEffect } from 'react'
import { useAppStore } from '../app/store.js'
import { sfx } from '../audio/sfx.js'
import Burst from '../ui/Burst.jsx'
import Button from '../ui/Button.jsx'
import Kbd from '../ui/Kbd.jsx'
import Panel from '../ui/Panel.jsx'
import ProductLogo from '../ui/ProductLogo.jsx'

/** Kartica posle zaustavljanja bubnja: samo naziv IDE-a i uputstvo za igru. */
export default function BannerScreen({ product, game }) {
  const startGame = useAppStore((s) => s.startGame)

  useEffect(() => sfx.play('banner'), [])

  // Enter ili Space pokreće igru, kao START na kabinetu.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.repeat || (event.key !== 'Enter' && event.code !== 'Space')) return
      if (event.target instanceof HTMLButtonElement) return // fokusirano dugme radi svoje
      event.preventDefault()
      sfx.play('click')
      startGame()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [startGame])

  return (
    <div className="grid h-full animate-screen-in place-items-center p-8">
      <Panel neon className="flex w-full max-w-xl animate-pop-in flex-col gap-7">
        <div className="flex items-center gap-5">
          <div className="relative shrink-0">
            <Burst sparks={14} distance={90} rings={1} flatten={1} />
            <ProductLogo product={product} size={64} />
          </div>
          <h1 className="text-accent-gradient glitch-in text-4xl font-bold tracking-tight">{product.name}</h1>
        </div>

        <div className="flex flex-col gap-4">
          <p className="text-fg">{game.rules}</p>
          <div className="flex flex-col gap-2">
            {game.controls.map((control) => (
              <div key={control.label} className="flex items-center gap-3 text-sm text-fg-muted">
                <span className="flex items-center gap-1.5">
                  {control.keys.map((key) => (
                    <Kbd key={key}>{key}</Kbd>
                  ))}
                </span>
                <span>{control.label}</span>
              </div>
            ))}
          </div>
        </div>

        <Button size="lg" className="w-full tracking-[0.2em]" onClick={startGame}>
          START
          <span className="font-mono text-[11px] font-normal tracking-normal opacity-70">↵</span>
        </Button>
      </Panel>
    </div>
  )
}
