import { createStore } from 'zustand/vanilla'

export const GAME_DURATION = 60 // sekundi, zajedničko za sve igre

/*
 * Sesija jedne partije: tajmer, skor, combo i iskakuće oznake.
 * Vanilla zustand store, da bi igre sa sopstvenom petljom (canvas, rAF) mogle
 * da čitaju i pišu stanje bez React re-rendera, a HUD da se pretplati selektorima.
 *
 * status: 'countdown' -> 'running' <-> 'paused' -> 'ended'
 * Za vreme pauze tajmer stoji, a igre (koje rade samo dok je status 'running') miruju.
 * razlog kraja (reason): 'timeout' | 'completed' | 'failed'
 */
export function createGameSession({ duration = GAME_DURATION, onEnd } = {}) {
  let nextPopupId = 0

  return createStore((set, get) => ({
    status: 'countdown',
    duration,
    timeLeft: duration,
    score: 0,
    combo: 0,
    popups: [],
    summary: null,

    start: () => {
      if (get().status === 'countdown') set({ status: 'running' })
    },

    pause: () => {
      if (get().status === 'running') set({ status: 'paused' })
    },

    resume: () => {
      if (get().status === 'paused') set({ status: 'running' })
    },

    /** Poziva ga GameShell na svaki frejm; dt je u sekundama. */
    tick: (dt) => {
      const state = get()
      if (state.status !== 'running') return
      const timeLeft = Math.max(0, state.timeLeft - dt)
      set({ timeLeft })
      if (timeLeft === 0) get().end('timeout')
    },

    /** points može biti negativan (oznaka je tada crvena); label je tekst oznake, npr. "+100". */
    addScore: (points, label) => {
      if (get().status !== 'running') return
      set((state) => ({ score: Math.max(0, state.score + points) }))
      if (label) get().popup(label, points < 0 ? 'danger' : 'accent')
    },

    setCombo: (combo) => set({ combo }),

    /** tone: 'accent' (boja proizvoda) ili 'danger' (crveno, za promašaje i greške). */
    popup: (text, tone = 'accent') =>
      set((state) => ({ popups: [...state.popups, { id: nextPopupId++, text, tone }] })),

    dismissPopup: (id) =>
      set((state) => ({ popups: state.popups.filter((popup) => popup.id !== id) })),

    /**
     * Igra usput ažurira svoj summary, da bi stigao do ekrana sa rezultatom i kada
     * partiju završi tajmer (end('timeout') zove tick, a ne igra).
     */
    setSummary: (summary) => set({ summary }),

    /** summary: podaci specifični za igru, za ekran sa rezultatom (npr. pogođene prečice). */
    end: (reason, summary = null) => {
      const state = get()
      if (state.status === 'ended') return
      set({ status: 'ended' })
      onEnd?.({ score: get().score, reason, timeLeft: state.timeLeft, summary: summary ?? state.summary })
    },
  }))
}
