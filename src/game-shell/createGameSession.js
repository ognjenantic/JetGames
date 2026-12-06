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
 *
 * Vreme se dobija napretkom: igra za svoj veliki korak (očišćen talas, nivo, runda,
 * izvršen upit...) zove addTime(sekunde) ili resetTime(). Preostalo vreme nikad ne
 * prelazi `duration`, pa partija bez napretka i dalje traje najviše 60 s.
 * `elapsed` je stvarno odigrano vreme (ne `duration - timeLeft`, jer se vreme dodaje).
 */
/*
 * Oznake bez zadatog mesta i velike najave ne idu preko sredine table, gde se igra:
 * stoje u „doku“ uz gornju ili donju ivicu table (`dockEdge`, crta ga `EventDock`).
 * Ivicu bira igra: stalno (`scoring.dock` u registry.js) ili usput (`setDockEdge`,
 * npr. suprotna polovina od igrača, vidi `dock.js`). U doku su oznake razbacane
 * vodoravno, u dva reda: oznaka koja stigne dok prethodna još stoji ide u drugi red,
 * da se ne preklope ni na uskom ekranu.
 * Igra može da zada i tačno mesto oznake (`at`, koordinate prozora: clientX/clientY),
 * npr. pojedeni paket ili otvorenu karticu, pa oznaka iskače baš tamo.
 */
const DOCK_X = [26, 74] // procenti širine table
const DOCK_MIN_GAP = 16 // procenata
const DOCK_ROW_WINDOW = 1100 // ms: koliko dugo prethodna oznaka zauzima svoj red
const MAX_POPUPS = 8

const rand = ([min, max]) => min + Math.random() * (max - min)

/** Mesto sledeće oznake u doku: red 0 (uz ivicu ili najavu) ili 1, i x u procentima. */
function dockSlot(last, now) {
  const row = last && now - last.at < DOCK_ROW_WINDOW ? 1 - last.row : 0
  let x = 50
  for (let attempt = 0; attempt < 6; attempt++) {
    x = rand(DOCK_X)
    if (!last || Math.abs(x - last.x) >= DOCK_MIN_GAP) break
  }
  return { row, x, at: now }
}

/** Veća nagrada = veća oznaka; tekst bez poena (npr. "Promašaj") ostaje osnovne veličine. */
function popupSize(points) {
  const value = Math.abs(points ?? 0)
  if (value >= 200) return 1.6
  if (value >= 100) return 1.3
  if (value >= 40) return 1.12
  return 1
}

export function createGameSession({ duration = GAME_DURATION, onEnd, dock = 'top' } = {}) {
  let nextId = 0
  let lastSlot = null

  return createStore((set, get) => ({
    status: 'countdown',
    duration,
    timeLeft: duration,
    // Odigrane sekunde (bez odbrojavanja i pauze).
    elapsed: 0,
    // Poslednje dobijeno vreme, HUD ga prikazuje po `id`-u: { id, seconds, reset }
    timeGain: null,
    score: 0,
    // Poslednja promena skora: HUD po `id`-u ponovo pokreće "udarac" animaciju.
    scoreEvent: { id: 0, points: 0 },
    combo: 0,
    // Combo metar igre (null = samo broj): { multiplier, progress 0..1 do sledećeg nivoa, timer 0..1 }
    meter: null,
    popups: [],
    // Velika najava u doku uz ivicu table (npr. "Runda očišćena", "25 zaredom").
    announcement: null,
    // Ivica table za najave i oznake bez mesta: 'top' | 'bottom'.
    dockEdge: dock,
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
      set({ timeLeft, elapsed: state.elapsed + dt })
      if (timeLeft === 0) get().end('timeout')
    },

    /**
     * Nagrada vremenom za napredak: dodaje `seconds`, najviše do punog tajmera.
     * Vraća stvarno dobijene sekunde (zaokružene), da ih igra napiše u svojoj najavi.
     */
    addTime: (seconds) => get().setTimeLeft(get().timeLeft + seconds),

    /** Veliki napredak (novi nivo, očišćen talas): tajmer se vraća na puno. Vraća dobijene sekunde. */
    resetTime: () => get().setTimeLeft(get().duration, { reset: true }),

    /** Zajedničko za addTime/resetTime: novo preostalo vreme (najviše `duration`) i oznaka u HUD-u. */
    setTimeLeft: (value, { reset = false } = {}) => {
      const state = get()
      if (state.status !== 'running') return 0
      const timeLeft = Math.min(state.duration, value)
      const gained = Math.round(timeLeft - state.timeLeft)
      if (gained <= 0) return 0
      set({ timeLeft, timeGain: { id: nextId++, seconds: gained, reset } })
      return gained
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
      // `options.fx === false` gasi taj odziv (tihi poeni, npr. čist prolaz u Rider-u).
      if (options.fx === false) return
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
     * options: points (veličina), at ({ x, y } u koordinatama prozora; bez toga u doku uz ivicu table),
     * variant (stil igre, npr. 'grade-perfect', 'pixel', 'terminal'), sub (manji drugi red),
     * icon (sličica posle teksta, iste visine kao cifre: 'heart' za izgubljen život),
     * anchor (uz `at`: 'left' = leva ivica oznake je u tački i oznaka ide desno, 'right' obrnuto;
     * vrh oznake je tada u tački, a oznaka se ne pomera u stranu; npr. pored tornja, da ne pređe preko njega),
     * slot (nova oznaka sa istim slot-om odmah sklanja prethodnu, da se ne slažu jedna preko druge).
     */
    popup: (text, tone = 'accent', options = {}) => {
      const { points = null, at = null, variant = null, sub = null, icon = null, anchor = null, slot = null } = options
      let place
      if (at) place = { client: true, x: at.x, y: at.y, anchor }
      else {
        lastSlot = dockSlot(lastSlot, Date.now())
        place = { dock: get().dockEdge, row: lastSlot.row, x: lastSlot.x }
      }
      const popup = {
        id: nextId++,
        text,
        sub,
        icon,
        tone,
        variant,
        size: popupSize(points),
        burst: points >= 100,
        rotate: rand([-4, 4]),
        drift: anchor ? 0 : rand([-28, 28]),
        slot,
        ...place,
      }
      set((state) => {
        const kept = slot ? state.popups.filter((other) => other.slot !== slot) : state.popups
        return { popups: [...kept.slice(1 - MAX_POPUPS), popup] }
      })
    },

    dismissPopup: (id) =>
      set((state) => ({ popups: state.popups.filter((popup) => popup.id !== id) })),

    /** Ivica doka za sledeće najave i oznake; one koje su već na ekranu ostaju gde su. */
    setDockEdge: (edge) => {
      if (get().dockEdge !== edge) set({ dockEdge: edge })
    },

    /**
     * Velika najava u doku uz ivicu table; nova zamenjuje staru.
     * options: sound (false kada igra uz najavu pušta svoj zvuk).
     */
    announce: (title, sub = null, tone = 'accent', { sound = true } = {}) => {
      if (get().status !== 'running') return
      set({ announcement: { id: nextId++, title, sub, tone, sound, edge: get().dockEdge } })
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
