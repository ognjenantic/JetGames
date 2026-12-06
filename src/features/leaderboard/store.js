import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { GAME_IDS, nicknameError, normalizeNickname, scoreError } from './rules.js'

export const TOP_N = 10
const API = '/api/scores'
const TIMEOUT = 8000 // ms

const emptyBoard = () => ({ games: Object.fromEntries(GAME_IDS.map((id) => [id, []])), overall: [] })

async function request(init) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT)
  try {
    const response = await fetch(API, { ...init, signal: controller.signal })
    const data = await response.json().catch(() => null)
    if (!response.ok) throw new Error(data?.error ?? 'Globalna lista trenutno nije dostupna. Pokušaj ponovo.')
    if (!data) throw new Error('Neispravan odgovor servera.')
    return data
  } catch (error) {
    if (error.name === 'AbortError' || error instanceof TypeError) {
      throw new Error('Globalna lista trenutno nije dostupna. Proveri vezu i pokušaj ponovo.', { cause: error })
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

/*
 * Globalni leaderboard (Cloudflare Pages Function functions/api/scores.js + D1).
 * Lokalno se pamte samo nadimak i poslednja preuzeta lista (`board`), da se lista vidi i bez mreže.
 * `status`: 'idle' (još nije učitano), 'loading', 'ready' (lista je sveža), 'offline' (server nedostupan, prikazan keš).
 */
export const useLeaderboardStore = create(
  persist(
    (set, get) => ({
      nickname: '',
      board: emptyBoard(),
      status: 'idle',

      /** Preuzima globalnu listu; greška ostavlja keš i prebacuje u 'offline'. */
      refresh: async () => {
        if (get().status === 'loading') return
        set({ status: 'loading' })
        try {
          const data = await request({ headers: { Accept: 'application/json' } })
          set({ board: { ...emptyBoard(), ...data, games: { ...emptyBoard().games, ...data.games } }, status: 'ready' })
        } catch {
          set({ status: 'offline' })
        }
      },

      /** Upisuje rezultat; vraća { rank, best } ili baca Error sa porukom za prikaz. */
      submitScore: async (gameId, rawNickname, score) => {
        const nickname = normalizeNickname(rawNickname)
        const invalid = nicknameError(nickname) ?? scoreError(gameId, score)
        if (invalid) throw new Error(invalid)
        set({ nickname })
        const result = await request({
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ gameId, nickname, score }),
        })
        set({ status: 'idle' })
        get().refresh()
        return result
      },
    }),
    {
      name: 'jetbrains-leaderboard',
      version: 3,
      partialize: ({ nickname, board }) => ({ nickname, board }),
      // v3: lista je globalna; stari lokalni rezultati (`entries`) se brišu, nadimak ostaje.
      migrate: (state) => ({ nickname: state?.nickname ?? '', board: emptyBoard() }),
    },
  ),
)

/** Top lista jedne igre. */
export const topForGame = (board, gameId, limit = TOP_N) => (board.games?.[gameId] ?? []).slice(0, limit)

/** Ukupna lista: zbir najboljih rezultata igrača po svakoj igri (računa server). */
export const topOverall = (board, limit = TOP_N) => (board.overall ?? []).slice(0, limit)
