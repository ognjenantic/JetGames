import { useAppStore } from '../app/store.js'
import Button from '../ui/Button.jsx'
import Kbd from '../ui/Kbd.jsx'
import Panel from '../ui/Panel.jsx'
import ProductLogo from '../ui/ProductLogo.jsx'

/** Informativna kartica posle zaustavljanja bubnja. */
export default function BannerScreen({ product, game }) {
  const startGame = useAppStore((s) => s.startGame)
  const goToMenu = useAppStore((s) => s.goToMenu)

  return (
    <div className="grid h-full animate-screen-in place-items-center p-8">
      <Panel glow className="flex w-full max-w-xl animate-pop-in flex-col gap-7">
        <div className="flex items-center gap-5">
          <ProductLogo product={product} size={80} />
          <div className="flex flex-col gap-1">
            <p className="text-xs font-semibold tracking-[0.25em] text-fg-muted uppercase">Izvučen proizvod</p>
            <h1 className="text-accent-gradient text-4xl font-bold tracking-tight">{product.name}</h1>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-fg">{product.description}</p>
          <p className="text-sm text-fg-muted">{product.fact}</p>
        </div>

        <div className="flex flex-col gap-3 rounded-lg border border-line bg-ink p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-accent">{game.title}</h2>
            <span className="rounded-md border border-line px-2 py-0.5 font-mono text-xs text-fg-muted">60 s</span>
          </div>
          <p className="text-sm text-fg-muted">{game.rules}</p>
          <div className="flex flex-col gap-2 pt-1">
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

        <div className="flex gap-3">
          <Button size="lg" className="flex-1" onClick={startGame}>
            START
          </Button>
          <Button variant="ghost" size="lg" onClick={goToMenu}>
            Spin ponovo
          </Button>
        </div>
      </Panel>
    </div>
  )
}
