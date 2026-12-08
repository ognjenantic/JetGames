import { create } from 'zustand'
import { useWalletStore } from '../features/wallet/store.js'

/*
 * Tok aplikacije kao mala mašina stanja (nema rutera, sve je jedan "kabinet"):
 *
 *   menu --selectProduct--> banner --startGame--> game --finishGame--> results
 *     ^                        |                                          |
 *     +--------goToMenu--------+------------------------------------------+
 *
 * 'leaderboard' je dostupan iz menija i sa ekrana rezultata, 'share' (QR kod ka sajtu) iz menija.
 * Iz igre se izlazi u meni preko pauze.
 * Skor svake završene partije ide i u saldo poena za slot aparat (features/wallet).
 */
export const SCREEN = {
  MENU: 'menu',
  BANNER: 'banner',
  GAME: 'game',
  RESULTS: 'results',
  LEADERBOARD: 'leaderboard',
  SHARE: 'share',
}

export const useAppStore = create((set) => ({
  screen: SCREEN.MENU,
  productId: null, // poslednji izvučeni IDE; određuje temu i sprečava ponavljanje
  result: null, // { gameId, score, reason, timeLeft, summary }
  run: 0, // broj pokrenutih partija; nova partija (i restart iz pauze) = nova sesija

  /** Bubanj je stao: tema prelazi na izvučeni proizvod, a banner dolazi posle kratkog prikaza. */
  revealProduct: (productId) => set({ productId }),
  selectProduct: (productId) => set({ productId, screen: SCREEN.BANNER }),
  startGame: () => set((s) => ({ screen: SCREEN.GAME, result: null, run: s.run + 1 })),
  /** Za testiranje (GamePicker u meniju): preskače bubanj i banner. */
  playProduct: (productId) => set((s) => ({ productId, screen: SCREEN.GAME, result: null, run: s.run + 1 })),
  finishGame: (result) => {
    useWalletStore.getState().deposit(result?.score)
    set({ result, screen: SCREEN.RESULTS })
  },
  goToMenu: () => set({ screen: SCREEN.MENU }),
  openLeaderboard: () => set({ screen: SCREEN.LEADERBOARD }),
  openShare: () => set({ screen: SCREEN.SHARE }),
}))
