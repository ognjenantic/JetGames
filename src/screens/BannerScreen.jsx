import { useAppStore } from '../app/store.js'
import Button from '../ui/Button.jsx'
import Kbd from '../ui/Kbd.jsx'
import Panel from '../ui/Panel.jsx'
import ProductLogo from '../ui/ProductLogo.jsx'

/** Informativna kartica posle zaustavljanja bubnja. TODO: završni dizajn i animacija ulaska. */
export default function BannerScreen({ product, game }) {
  const startGame = useAppStore((s) => s.startGame)
  const goToMenu = useAppStore((s) => s.goToMenu)

  return (
    <div className="grid h-full place-items-center p-8">
      <Panel glow className="flex w-full max-w-xl animate-pop-in flex-col gap-6">
        <div className="flex items-center gap-4">
          <ProductLogo product={product} />
          <h1 className="text-3xl font-bold">{product.name}</h1>
        </div>
        <p className="text-fg">{product.description}</p>
        <p className="text-sm text-fg-muted">{product.fact}</p>

        <div className="flex flex-col gap-3 border-t border-line pt-6">
          <h2 className="font-semibold text-accent">{game.title}</h2>
          <p className="text-sm text-fg-muted">{game.rules}</p>
          {game.controls.map((control) => (
            <div key={control.label} className="flex items-center gap-2 text-sm text-fg-muted">
              {control.keys.map((key) => (
                <Kbd key={key}>{key}</Kbd>
              ))}
              <span>{control.label}</span>
            </div>
          ))}
        </div>

        <div className="flex gap-3">
          <Button onClick={startGame}>START</Button>
          <Button variant="ghost" onClick={goToMenu}>
            Nazad / Spin ponovo
          </Button>
        </div>
      </Panel>
    </div>
  )
}
