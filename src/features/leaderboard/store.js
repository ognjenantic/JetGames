import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const KEPT_PER_GAME = 50
export const TOP_N = 10

/*
 * Leaderboard se čuva lokalno (localStorage). Ako kasnije dođe backend,
 * menja se samo ovaj fajl: ostatak aplikacije koristi submitScore i selektore ispod.
 */
export const useLeaderboardStore = create(
  persist(
    (set) => ({
      nickname: '',
      entries: {}, // { [gameId]: [{ nickname, score, date }] } sortirano opadajuće

      setNickname: (nickname) => set({ nickname }),

      submitScore: (gameId, nickname, score) =>
        set((state) => {
          const list = [...(state.entries[gameId] ?? []), { nickname, score, date: Date.now() }]
            .sort((a, b) => b.score - a.score)
            .slice(0, KEPT_PER_GAME)
          return { nickname, entries: { ...state.entries, [gameId]: list } }
        }),
    }),
    {
      name: 'jetbrains-leaderboard',
      version: 2,
      // v2: CLion igra Shortcut Hero je zamenjena Malloc Tower-om; stari rezultati ne bi smeli da ulaze u ukupnu listu.
      migrate: (state, version) => {
        if (version < 2 && state?.entries) {
          const entries = { ...state.entries }
          delete entries['shortcut-hero']
          return { ...state, entries }
        }
        return state
      },
    },
  ),
)

/** Top lista jedne igre. */
export const topForGame = (entries, gameId, limit = TOP_N) =>
  (entries[gameId] ?? []).slice(0, limit)

/** Ukupna lista: zbir najboljih rezultata igrača po svakoj igri. */
export function topOverall(entries, limit = TOP_N) {
  const totals = new Map()
  for (const list of Object.values(entries)) {
    const best = new Map()
    for (const { nickname, score } of list) {
      best.set(nickname, Math.max(best.get(nickname) ?? 0, score))
    }
    for (const [nickname, score] of best) {
      totals.set(nickname, (totals.get(nickname) ?? 0) + score)
    }
  }
  return [...totals]
    .map(([nickname, score]) => ({ nickname, score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

/** Lični rekord igrača u jednoj igri (0 ako nema rezultata). */
export const personalBest = (entries, gameId, nickname) =>
  Math.max(0, ...(entries[gameId] ?? []).filter((e) => e.nickname === nickname).map((e) => e.score))

/** Plasman (1 = prvi) koji bi dati skor imao u igri. */
export const rankFor = (entries, gameId, score) =>
  (entries[gameId] ?? []).filter((e) => e.score > score).length + 1
