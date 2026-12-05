import { useAppStore } from '../app/store.js'
import QuickMenu from '../features/dev/QuickMenu.jsx'
import SlotReel from '../features/slot/SlotReel.jsx'
import Button from '../ui/Button.jsx'

// Zvanični JetBrains logo: src/assets/logos/jetbrains.svg. Dok fajla nema, mesto ostaje prazno.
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
    <div className="relative flex h-full flex-col items-center justify-center gap-10">
      {import.meta.env.DEV && <QuickMenu />}
      <div className="h-16">
        {jetbrainsLogo && <img src={jetbrainsLogo} alt="JetBrains" className="h-full" />}
      </div>
      <SlotReel previousId={productId} onResult={(product) => selectProduct(product.id)} />
      <Button variant="ghost" onClick={openLeaderboard}>
        Leaderboard
      </Button>
    </div>
  )
}
