import { SCREEN, useAppStore } from './app/store.js'
import { useSoundtrack } from './audio/useSoundtrack.js'
import { getProduct } from './data/products.js'
import { useGraphicsStore } from './features/graphics/store.js'
import { getGame } from './games/registry.js'
import BannerScreen from './screens/BannerScreen.jsx'
import GameScreen from './screens/GameScreen.jsx'
import LeaderboardScreen from './screens/LeaderboardScreen.jsx'
import MenuScreen from './screens/MenuScreen.jsx'
import ResultsScreen from './screens/ResultsScreen.jsx'
import ArcadeBackdrop from './ui/ArcadeBackdrop.jsx'
import AudioControls from './ui/AudioControls.jsx'
import GraphicsToggle from './ui/GraphicsToggle.jsx'
import ProductTheme from './ui/ProductTheme.jsx'

export default function App() {
  const screen = useAppStore((s) => s.screen)
  const productId = useAppStore((s) => s.productId)
  const result = useAppStore((s) => s.result)
  const run = useAppStore((s) => s.run)
  const lite = useGraphicsStore((s) => s.quality === 'lite')

  const product = getProduct(productId)
  const game = product && getGame(product.gameId)
  useSoundtrack(screen, product?.gameId)

  return (
    <ProductTheme product={product} className={`relative isolate h-full overflow-hidden ${lite ? 'gfx-lite' : ''}`}>
      <ArcadeBackdrop dim={screen === SCREEN.GAME} />
      {/* Svaki ekran ulazi sa kratkim bljeskom u boji proizvoda. */}
      <div key={screen} className="relative z-10 h-full">
        {screen === SCREEN.MENU && <MenuScreen />}
        {screen === SCREEN.BANNER && <BannerScreen product={product} game={game} />}
        {screen === SCREEN.GAME && <GameScreen key={run} product={product} game={game} />}
        {screen === SCREEN.RESULTS && <ResultsScreen product={product} game={game} result={result} />}
        {screen === SCREEN.LEADERBOARD && <LeaderboardScreen />}
        <span aria-hidden="true" className="screen-flash screen-flash-soft" />
      </div>
      {/* Meni i igra imaju prekidače zvuka u svom toolbar-u; ostali ekrani ovde, u uglu. */}
      {screen !== SCREEN.MENU && screen !== SCREEN.GAME && <AudioControls className="fixed top-4 right-4 z-20" />}
      {/* Kvalitet efekata: dole desno na svim ekranima osim igre (tamo je u dijalogu pauze, da ne pokriva tablu). */}
      {screen !== SCREEN.GAME && <GraphicsToggle className="fixed right-4 bottom-4 z-[110]" />}
    </ProductTheme>
  )
}
