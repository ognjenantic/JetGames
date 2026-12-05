import { create } from 'zustand'

/*
 * Tok aplikacije kao mala mašina stanja (nema rutera, sve je jedan "kabinet"):
 *
 *   menu --selectProduct--> banner --startGame--> game --finishGame--> results
 *     ^                        |                                          |
 *     +--------goToMenu--------+------------------------------------------+
 *
 * 'leaderboard' je dostupan iz menija i sa ekrana rezultata.
 */
export const SCREEN = {
  MENU: 'menu',
  BANNER: 'banner',
  GAME: 'game',
  RESULTS: 'results',
  LEADERBOARD: 'leaderboard',
}

export const useAppStore = create((set) => ({
  screen: SCREEN.MENU,
  productId: null, // poslednji izvučeni IDE; određuje temu i sprečava ponavljanje
  result: null, // { gameId, score, reason, timeLeft, summary }

  selectProduct: (productId) => set({ productId, screen: SCREEN.BANNER }),
  startGame: () => set({ screen: SCREEN.GAME, result: null }),
  /** Samo za testiranje (QuickMenu): preskače bubanj i banner. */
  playProduct: (productId) => set({ productId, screen: SCREEN.GAME, result: null }),
  finishGame: (result) => set({ result, screen: SCREEN.RESULTS }),
  goToMenu: () => set({ screen: SCREEN.MENU }),
  openLeaderboard: () => set({ screen: SCREEN.LEADERBOARD }),
}))
