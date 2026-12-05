import { SCREEN, useAppStore } from './app/store.js'
import { getProduct } from './data/products.js'
import { getGame } from './games/registry.js'
import BannerScreen from './screens/BannerScreen.jsx'
import GameScreen from './screens/GameScreen.jsx'
import LeaderboardScreen from './screens/LeaderboardScreen.jsx'
import MenuScreen from './screens/MenuScreen.jsx'
import ResultsScreen from './screens/ResultsScreen.jsx'
import ProductTheme from './ui/ProductTheme.jsx'

export default function App() {
  const screen = useAppStore((s) => s.screen)
  const productId = useAppStore((s) => s.productId)
  const result = useAppStore((s) => s.result)
  const run = useAppStore((s) => s.run)

  const product = getProduct(productId)
  const game = product && getGame(product.gameId)

  return (
    <ProductTheme product={product} className="app-bg h-full">
      {screen === SCREEN.MENU && <MenuScreen />}
      {screen === SCREEN.BANNER && <BannerScreen product={product} game={game} />}
      {screen === SCREEN.GAME && <GameScreen key={run} product={product} game={game} />}
      {screen === SCREEN.RESULTS && <ResultsScreen product={product} game={game} result={result} />}
      {screen === SCREEN.LEADERBOARD && <LeaderboardScreen />}
    </ProductTheme>
  )
}
