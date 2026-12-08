import { useEffect, useState } from 'react'
import { useAppStore } from '../app/store.js'
import { topOverall, useLeaderboardStore } from '../features/leaderboard/store.js'
import GamePicker from '../features/quick-play/GamePicker.jsx'
import TripleReel from '../features/slot/TripleReel.jsx'
import SlotReel from '../features/slot/SlotReel.jsx'
import AudioControls from '../ui/AudioControls.jsx'
import GraphicsToggle from '../ui/GraphicsToggle.jsx'
import IconButton from '../ui/IconButton.jsx'
import { QrIcon, TrophyIcon } from '../ui/icons.jsx'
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
  const openShare = useAppStore((s) => s.openShare)
  const board = useLeaderboardStore((s) => s.board)
  const leader = topOverall(board, 1)[0] ?? null
  // Globalna lista se osvežava svaki put kad se vrati u meni (HI-SCORE).
  const refreshLeaderboard = useLeaderboardStore((s) => s.refresh)
  useEffect(() => {
    refreshLeaderboard()
  }, [refreshLeaderboard])
  // Bubanj je stao: bljesak preko celog ekrana (key ga pokreće ispočetka).
  const [landed, setLanded] = useState(0)
  const onLand = (product) => {
    revealProduct(product.id)
    setLanded((n) => n + 1)
  }
  const onResult = (product) => selectProduct(product.id)
  // Slot aparat sa tri bubnja (tri brza pritiska na Space/SPIN): igra se za poene sa salda, ne vodi u igru.
  // X ili Esc vraća običan bubanj.
  const [machine, setMachine] = useState(false)

  return (
    <div className="relative h-full animate-screen-in overflow-x-hidden overflow-y-auto">
      {/*
        Raspored je kolona: gornja traka (HI-SCORE, zvuk, leaderboard), sadržaj i donja traka (efekti).
        Trake su u toku stranice, ne preko nje, pa se ni na jednom ekranu ne preklapaju sa logom,
        bubnjem ili SPIN dugmetom; ako sve ne stane, ekran se skroluje.
        Sadržaj: uspravno naslov iznad bubnja; nizak ekran (telefon položeno) naslov levo, bubanj desno.
        Bubanj se smanjuje sa visinom ekrana (.slot-fit).
        Desktop (miš, od lg): trake lebde u uglovima, pa sadržaj ima celu visinu i bubanj je veći.
      */}
      <div className="flex min-h-full flex-col">
        <div className="flex items-start justify-between gap-3 p-3 sm:p-4 lg:pointer-fine:pointer-events-none lg:pointer-fine:absolute lg:pointer-fine:inset-x-0 lg:pointer-fine:top-0 lg:pointer-fine:z-20 *:pointer-events-auto">
          {/* HI-SCORE kao na arkadnom kabinetu: najbolji ukupni rezultat. */}
          {leader ? (
            <div className="flex items-baseline gap-2 rounded-lg border border-line-strong bg-panel/70 px-2.5 py-1.5 font-mono text-xs sm:gap-3 sm:px-3">
              <span className="arcade-text text-[10px]">
                <span className="glow-fill">Hi-score</span>
              </span>
              <span className="font-bold text-fg tabular-nums">{leader.score}</span>
              <span className="hidden max-w-32 truncate text-fg-muted min-[420px]:inline">{leader.nickname}</span>
            </div>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-0.5">
            <AudioControls />
            {/* Izbor igre za testiranje: odmah pokreće igru, bez bubnja i bannera (i u produkciji). */}
            <GamePicker />
            {/* QR kod ka sajtu je na svom ekranu (skeniraj sa kabineta i igraj na telefonu). */}
            <IconButton
              label="Igraj na telefonu"
              onMouseDown={(event) => event.preventDefault()}
              onClick={openShare}
            >
              <QrIcon />
            </IconButton>
            <IconButton
              label="Leaderboard"
              // Bez fokusa posle klika, da Space ne bi otvorio leaderboard umesto da zavrti bubanj.
              onMouseDown={(event) => event.preventDefault()}
              onClick={openLeaderboard}
            >
              <TrophyIcon />
            </IconButton>
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-2 sm:gap-8 short:flex-row short:gap-10">
          <div className="flex flex-col items-center gap-5">
            <header className="flex flex-col items-center gap-3 text-center">
              {jetbrainsLogo ? (
                <h1>
                  <img
                    src={jetbrainsLogo}
                    alt="JetBrains"
                    className="logo-glow h-12 w-auto max-w-[80vw] select-none sm:h-16 short:h-10"
                    draggable={false}
                  />
                </h1>
              ) : (
                <h1 className="text-5xl font-bold tracking-tight">
                  Jet<span className="text-accent-gradient">Brains</span>
                </h1>
              )}
              <p className="text-sm text-fg-muted sm:text-base">
                {machine ? 'Tri ista u liniji = ulog × množilac' : 'Zavrti i otkrij svoj JetBrains proizvod'}
              </p>
            </header>
            <PressSpace className="hidden short:pointer-fine:flex" />
          </div>

          <div className="slot-fit relative">
            {machine ? (
              <TripleReel
                previousId={productId}
                onLand={onLand}
                onClose={() => setMachine(false)}
              />
            ) : (
              <SlotReel previousId={productId} onLand={onLand} onResult={onResult} onMachine={() => setMachine(true)} />
            )}
          </div>

          {/* Na telefonu nema Space-a: SPIN je dugme. */}
          <PressSpace className="hidden tall:pointer-fine:flex" />
        </div>

        <div className="flex justify-end p-3 sm:p-4 lg:pointer-fine:absolute lg:pointer-fine:right-0 lg:pointer-fine:bottom-0 lg:pointer-fine:z-20">
          <GraphicsToggle />
        </div>
      </div>

      {landed > 0 && <span key={landed} aria-hidden="true" className="screen-flash" />}
    </div>
  )
}

function PressSpace({ className }) {
  return (
    <p className={`items-center gap-2.5 text-xs text-fg-muted ${className}`}>
      <span className="arcade-text blink-arcade">
        <span className="glow-fill">Press</span>
      </span> <Kbd>Space</Kbd>
    </p>
  )
}
