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
/*
 * Oznake bez zadatog mesta iskaču razbacane po sredini table, kao u arkadnim igrama:
 * nasumično u centralnoj zoni (procenti table), dovoljno daleko od prethodne.
 * Igra može da zada i tačno mesto (`at`, koordinate prozora: clientX/clientY),
 * npr. pojedeni paket ili otvorenu karticu, pa oznaka iskače baš tamo.
 */
const POPUP_ZONE = { x: [24, 76], y: [26, 64] }
const POPUP_MIN_GAP = 16 // procenata
const MAX_POPUPS = 8

const rand = ([min, max]) => min + Math.random() * (max - min)

function scatter(last) {
  let x = 50
  let y = 45
  for (let attempt = 0; attempt < 6; attempt++) {
    x = rand(POPUP_ZONE.x)
    y = rand(POPUP_ZONE.y)
    if (!last || Math.hypot(x - last.x, y - last.y) >= POPUP_MIN_GAP) break
  }
  return { x, y }
}

/** Veća nagrada = veća oznaka; tekst bez poena (npr. "Promašaj") ostaje osnovne veličine. */
function popupSize(points) {
  const value = Math.abs(points ?? 0)
  if (value >= 200) return 1.6
  if (value >= 100) return 1.3
  if (value >= 40) return 1.12
  return 1
}

export function createGameSession({ duration = GAME_DURATION, onEnd } = {}) {
  let nextId = 0
  let lastScatter = null

  return createStore((set, get) => ({
    status: 'countdown',
    duration,
    timeLeft: duration,
    score: 0,
    // Poslednja promena skora: HUD po `id`-u ponovo pokreće "udarac" animaciju.
    scoreEvent: { id: 0, points: 0 },
    combo: 0,
    // Combo metar igre (null = samo broj): { multiplier, progress 0..1 do sledećeg nivoa, timer 0..1 }
    meter: null,
    popups: [],
    // Velika najava na sredini table (npr. "Runda očišćena", "25 zaredom").
    announcement: null,
    summary: null,
    reason: null, // razlog kraja, kada je status 'ended'
    // Poslednji efekat table (GameShell/BoardFrame ga crta po `id`-u): { id, kind, tone, strength }
    effect: null,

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

    /**
     * points može biti negativan (oznaka je tada crvena); label je tekst oznake, npr. "+100".
     * options idu oznaci (vidi popup): { at, variant, sub }.
     */
    addScore: (points, label, options = {}) => {
      if (get().status !== 'running') return
      set((state) => ({
        score: Math.max(0, state.score + points),
        scoreEvent: { id: state.scoreEvent.id + 1, points },
      }))
      if (label) get().popup(label, points < 0 ? 'danger' : 'accent', { points, ...options })
      // Arkadni odziv table: greška je trese i ivica bljesne crveno, velika nagrada bljesne u boji proizvoda.
      if (points < 0) get().fx('shake', { tone: 'danger', strength: points <= -50 ? 9 : 5 })
      else if (points >= 100) get().fx('edge')
    },

    /**
     * Efekat preko table: 'shake' (udarac, ivica bljesne), 'edge' (sjaj ivice), 'flash' (bljesak).
     * options: tone ('accent' | 'danger'), strength (px, za shake). addScore i announce ga zovu sami;
     * igra ga sme pozvati i direktno za svoje velike momente.
     */
    fx: (kind, { tone = 'accent', strength = 6 } = {}) => {
      if (get().status !== 'running') return
      set({ effect: { id: nextId++, kind, tone, strength } })
    },

    /**
     * combo: broj uzastopnih uspeha. meter (opciono) opisuje combo metar igre:
     * { multiplier, progress (0..1 do sledećeg množioca), timer (0..1, combo ističe kad padne na 0) }.
     */
    setCombo: (combo, meter = null) => set({ combo, meter }),

    /**
     * Iskakuća oznaka. tone: 'accent' (boja proizvoda) ili 'danger' (crveno).
     * options: points (veličina), at ({ x, y } u koordinatama prozora; bez toga razbacano),
     * variant (stil igre, npr. 'grade-perfect', 'pixel', 'terminal'), sub (manji drugi red),
     * icon (sličica posle teksta, iste visine kao cifre: 'heart' za izgubljen život).
     */
    popup: (text, tone = 'accent', options = {}) => {
      const { points = null, at = null, variant = null, sub = null, icon = null } = options
      let place
      if (at) place = { client: true, x: at.x, y: at.y }
      else place = lastScatter = scatter(lastScatter)
      const popup = {
        id: nextId++,
        text,
        sub,
        icon,
        tone,
        variant,
        size: popupSize(points),
        burst: points >= 100,
        rotate: at ? rand([-4, 4]) : rand([-9, 9]),
        drift: rand([-28, 28]),
        ...place,
      }
      set((state) => ({ popups: [...state.popups.slice(1 - MAX_POPUPS), popup] }))
    },

    dismissPopup: (id) =>
      set((state) => ({ popups: state.popups.filter((popup) => popup.id !== id) })),

    /** Velika najava preko sredine table; nova zamenjuje staru. */
    announce: (title, sub = null, tone = 'accent') => {
      if (get().status !== 'running') return
      set({ announcement: { id: nextId++, title, sub, tone } })
      get().fx('flash', { tone })
    },

    dismissAnnouncement: (id) => {
      if (get().announcement?.id === id) set({ announcement: null })
    },

    /**
     * Igra usput ažurira svoj summary, da bi stigao do ekrana sa rezultatom i kada
     * partiju završi tajmer (end('timeout') zove tick, a ne igra).
     */
    setSummary: (summary) => set({ summary }),

    /** summary: podaci specifični za igru, za ekran sa rezultatom (npr. pogođene prečice). */
    end: (reason, summary = null) => {
      const state = get()
      if (state.status === 'ended') return
      set({ status: 'ended', reason })
      onEnd?.({ score: get().score, reason, timeLeft: state.timeLeft, summary: summary ?? state.summary })
    },
  }))
}
