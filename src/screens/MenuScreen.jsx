import { useAppStore } from '../app/store.js'
import QuickMenu from '../features/dev/QuickMenu.jsx'
import SlotReel from '../features/slot/SlotReel.jsx'
import IconButton from '../ui/IconButton.jsx'
import { TrophyIcon } from '../ui/icons.jsx'
import Kbd from '../ui/Kbd.jsx'

// Zvanični JetBrains logo (svetla varijanta za tamnu pozadinu): src/assets/logos/jetbrains.svg.
// Kada fajl postoji, logo zamenjuje tekstualni naslov; dok ga nema, prikazuje se tekst.
const jetbrainsLogo =
  import.meta.glob('../assets/logos/jetbrains.svg', {
    eager: true,
    query: '?url',
    import: 'default',
  })['../assets/logos/jetbrains.svg'] ?? null

export default function MenuScreen() {
  const productId = useAppStore((s) => s.productId)
  const selectProduct = useAppStore((s) => s.selectProduct)
  const revealProduct = useAppStore((s) => s.revealProduct)
  const openLeaderboard = useAppStore((s) => s.openLeaderboard)

  return (
    <div className="relative flex h-full animate-screen-in flex-col items-center justify-center gap-8">
      {import.meta.env.DEV && <QuickMenu />}

      <IconButton
        label="Leaderboard"
        className="absolute top-5 right-5"
        // Bez fokusa posle klika, da Space ne bi otvorio leaderboard umesto da zavrti bubanj.
        onMouseDown={(event) => event.preventDefault()}
        onClick={openLeaderboard}
      >
        <TrophyIcon />
      </IconButton>

      <header className="flex flex-col items-center gap-3 text-center">
        {jetbrainsLogo ? (
          <h1>
            <img
              src={jetbrainsLogo}
              alt="JetBrains"
              className="h-16 w-auto select-none"
              draggable={false}
            />
          </h1>
        ) : (
          <h1 className="text-5xl font-bold tracking-tight">
            Jet<span className="text-accent-gradient">Brains</span>
          </h1>
        )}
        <p className="text-sm tracking-[0.3em] text-fg-muted uppercase">Zavrti. Izvuci. Igraj.</p>
      </header>

      <SlotReel
        previousId={productId}
        onLand={(product) => revealProduct(product.id)}
        onResult={(product) => selectProduct(product.id)}
      />

      <p className="flex items-center gap-2 text-xs text-fg-muted">
        ili pritisni <Kbd>Space</Kbd>
      </p>
    </div>
  )
}
