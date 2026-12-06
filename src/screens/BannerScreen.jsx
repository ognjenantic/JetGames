import { useEffect } from 'react'
import { useAppStore } from '../app/store.js'
import { sfx } from '../audio/sfx.js'
import Burst from '../ui/Burst.jsx'
import Button from '../ui/Button.jsx'
import IconButton from '../ui/IconButton.jsx'
import { CloseIcon } from '../ui/icons.jsx'
import Kbd from '../ui/Kbd.jsx'
import Panel from '../ui/Panel.jsx'
import ProductLogo from '../ui/ProductLogo.jsx'
import { TOUCH_QUERY, useMediaQuery } from '../ui/useMediaQuery.js'

/** Kartica posle zaustavljanja bubnja: samo naziv IDE-a i uputstvo za igru. */
export default function BannerScreen({ product, game }) {
  const startGame = useAppStore((s) => s.startGame)
  const goToMenu = useAppStore((s) => s.goToMenu)
  // Na telefonu se prikazuju kontrole na dodir (ako ih igra ima), umesto tastera.
  const touch = useMediaQuery(TOUCH_QUERY)
  const controls = (touch && game.touch) || game.controls

  useEffect(() => sfx.play('banner'), [])

  // Enter ili Space pokreće igru, kao START na kabinetu; Esc odustaje i vraća na bubanj.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.repeat) return
      if (event.key === 'Escape') {
        event.preventDefault()
        sfx.play('click')
        goToMenu()
        return
      }
      if (event.key !== 'Enter' && event.code !== 'Space') return
      if (event.target instanceof HTMLButtonElement) return // fokusirano dugme radi svoje
      event.preventDefault()
      sfx.play('click')
      startGame()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [startGame, goToMenu])

  return (
    <div className="h-full animate-screen-in overflow-y-auto">
      <div className="flex min-h-full items-center justify-center px-4 py-16 sm:p-8 short:py-4">
        <Panel neon className="flex w-full max-w-xl animate-pop-in flex-col gap-5 sm:gap-7 short:gap-4">
          {/* Odustajanje od izvučene igre: nazad na bubanj. */}
          <IconButton label="Odustani (Esc)" className="absolute top-2 right-2 z-10 sm:top-3 sm:right-3" onClick={goToMenu}>
            <CloseIcon className="size-4" />
          </IconButton>

          <div className="flex items-center gap-4 pr-8 sm:gap-5">
            <div className="relative shrink-0">
              <Burst sparks={14} distance={90} rings={1} flatten={1} />
              <ProductLogo product={product} size={touch ? 52 : 64} />
            </div>
            <h1 className="text-accent-gradient glitch-in text-3xl font-bold tracking-tight sm:text-4xl">{product.name}</h1>
          </div>

          <div className="flex flex-col gap-4">
            <p className="text-[15px] text-fg sm:text-base">{game.rules}</p>
            <div className="flex flex-col gap-2">
              {controls.map((control) => (
                <div key={control.label} className="flex items-center gap-3 text-sm text-fg-muted">
                  <span className="flex shrink-0 items-center gap-1.5">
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
            <span className="font-mono text-[11px] font-normal tracking-normal opacity-70 pointer-coarse:hidden">↵</span>
          </Button>
        </Panel>
      </div>
    </div>
  )
}
