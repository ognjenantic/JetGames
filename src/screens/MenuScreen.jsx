import { useAppStore } from '../app/store.js'
import SlotReel from '../features/slot/SlotReel.jsx'
import Button from '../ui/Button.jsx'

export default function MenuScreen() {
  const productId = useAppStore((s) => s.productId)
  const selectProduct = useAppStore((s) => s.selectProduct)
  const openLeaderboard = useAppStore((s) => s.openLeaderboard)

  return (
    <div className="flex h-full flex-col items-center justify-center gap-10">
      <h1 className="text-4xl font-bold tracking-tight">JetBet</h1>
      <SlotReel previousId={productId} onResult={(product) => selectProduct(product.id)} />
      <Button variant="ghost" onClick={openLeaderboard}>
        Leaderboard
      </Button>
    </div>
  )
}
