import { useAppStore } from '../app/store.js'
import QuickMenu from '../features/dev/QuickMenu.jsx'
import SlotReel from '../features/slot/SlotReel.jsx'
import Button from '../ui/Button.jsx'
import Kbd from '../ui/Kbd.jsx'

// Zvanični JetBrains logo: src/assets/logos/jetbrains.svg. Dok fajla nema, prikazuje se samo naziv igre.
const jetbrainsLogo =
  import.meta.glob('../assets/logos/jetbrains.svg', {
    eager: true,
    query: '?url',
    import: 'default',
  })['../assets/logos/jetbrains.svg'] ?? null

export default function MenuScreen() {
  const productId = useAppStore((s) => s.productId)
  const selectProduct = useAppStore((s) => s.selectProduct)
  const openLeaderboard = useAppStore((s) => s.openLeaderboard)

  return (
    <div className="relative flex h-full animate-screen-in flex-col items-center justify-center gap-8">
      {import.meta.env.DEV && <QuickMenu />}

      <header className="flex flex-col items-center gap-3 text-center">
        {jetbrainsLogo && <img src={jetbrainsLogo} alt="JetBrains" className="h-12" />}
        <h1 className="text-5xl font-bold tracking-tight">
          Jet<span className="text-accent-gradient">Bet</span>
        </h1>
        <p className="text-sm tracking-[0.3em] text-fg-muted uppercase">Zavrti. Izvuci. Igraj.</p>
      </header>

      <SlotReel previousId={productId} onResult={(product) => selectProduct(product.id)} />

      <div className="flex flex-col items-center gap-4">
        <p className="flex items-center gap-2 text-xs text-fg-muted">
          ili pritisni <Kbd>Space</Kbd>
        </p>
        <Button variant="ghost" onClick={openLeaderboard}>
          Leaderboard
        </Button>
      </div>
    </div>
  )
}
