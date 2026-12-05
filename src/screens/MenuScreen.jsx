import { useState } from 'react'
import { useAppStore } from '../app/store.js'
import QuickMenu from '../features/dev/QuickMenu.jsx'
import { topOverall, useLeaderboardStore } from '../features/leaderboard/store.js'
import SlotMachine from '../features/slot/SlotMachine.jsx'
import SlotReel from '../features/slot/SlotReel.jsx'
import AudioControls from '../ui/AudioControls.jsx'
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
  const entries = useLeaderboardStore((s) => s.entries)
  const leader = topOverall(entries, 1)[0] ?? null
  // Bubanj je stao: bljesak preko celog ekrana (key ga pokreće ispočetka).
  const [landed, setLanded] = useState(0)
  const onLand = (product) => {
    revealProduct(product.id)
    setLanded((n) => n + 1)
  }
  const onResult = (product) => selectProduct(product.id)
  // Slot aparat sa tri bubnja (tri brza pritiska na Space/SPIN); X ili Esc vraća običan bubanj.
  const [machine, setMachine] = useState(false)

  return (
    <div className="relative flex h-full animate-screen-in flex-col items-center justify-center gap-8">
      {import.meta.env.DEV && <QuickMenu />}

      {/* HI-SCORE kao na arkadnom kabinetu: najbolji ukupni rezultat. */}
      {leader && (
        <div className="absolute top-4 left-4 flex items-baseline gap-3 rounded-lg border border-line-strong bg-panel/70 px-3 py-1.5 font-mono text-xs">
          <span className="arcade-text text-[10px]">Hi-score</span>
          <span className="font-bold text-fg tabular-nums">{leader.score}</span>
          <span className="max-w-32 truncate text-fg-muted">{leader.nickname}</span>
        </div>
      )}

      <div className="absolute top-4 right-4 flex items-center gap-0.5">
        <AudioControls />
        <IconButton
          label="Leaderboard"
          // Bez fokusa posle klika, da Space ne bi otvorio leaderboard umesto da zavrti bubanj.
          onMouseDown={(event) => event.preventDefault()}
          onClick={openLeaderboard}
        >
          <TrophyIcon />
        </IconButton>
      </div>

      <header className="flex flex-col items-center gap-3 text-center">
        {jetbrainsLogo ? (
          <h1>
            <img
              src={jetbrainsLogo}
              alt="JetBrains"
              className="logo-glow h-16 w-auto select-none"
              draggable={false}
            />
          </h1>
        ) : (
          <h1 className="text-5xl font-bold tracking-tight">
            Jet<span className="text-accent-gradient">Brains</span>
          </h1>
        )}
        <p className="text-base text-fg-muted">
          {machine ? 'Veži tri ista u liniji' : 'Zavrti i otkrij svoj JetBrains proizvod'}
        </p>
      </header>

      {machine ? (
        <SlotMachine
          previousId={productId}
          onLand={onLand}
          onResult={onResult}
          onClose={() => setMachine(false)}
        />
      ) : (
        <SlotReel previousId={productId} onLand={onLand} onResult={onResult} onMachine={() => setMachine(true)} />
      )}

      <p className="flex items-center gap-2.5 text-xs text-fg-muted">
        <span className="arcade-text blink-arcade">Press</span> <Kbd>Space</Kbd>
      </p>

      {landed > 0 && <span key={landed} aria-hidden="true" className="screen-flash" />}
    </div>
  )
}
