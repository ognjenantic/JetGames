import { STACK } from './stack.js'

/*
 * Logika Web Stack Memory-ja, bez React-a i DOM-a.
 *
 * Runda je tabla zatvorenih kartica; svaki par je tehnologija + njen isečak koda.
 * Faze runde: 'idle' (zatvorene, pre početka) -> 'peek' (kratko otvorene,
 * "indeksiranje") -> 'play' -> 'cleared'. Posle dve pogrešne kartice faza je
 * 'wrong' dok se ne zatvore (ili dok igrač ne klikne sledeću).
 *
 * click() i findUsages() vraćaju događaje; komponenta ih pretvara u skor i zvuk.
 */

export const PAIR_POINTS = 100
export const FIND_USAGES_CHARGES = 3
const ROUNDS = [
  { pairs: 6, cols: 4 },
  { pairs: 8, cols: 4 },
  { pairs: 10, cols: 5 },
]

/** Množilac za combo: +0.5 na svaka 3 para zaredom bez greške, najviše x3. */
export const comboMultiplier = (combo) => Math.min(3, 1 + Math.floor(combo / 3) * 0.5)
export const roundBonus = (round) => 150 + 50 * round
/** Dodatak za rundu očišćenu bez ijednog promašaja. */
export const FLAWLESS_BONUS = 200
/** Trajanje "indeksiranja" na početku runde, u ms. */
export const peekDuration = (pairs) => 2000 + pairs * 200

function shuffle(items) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function createEngine() {
  let round = 0
  let layout = ROUNDS[0]
  let cards = []
  let open = []
  let phase = 'idle'
  let nextId = 0
  let previous = new Set() // tehnologije iz prošle runde, da se tabla menja
  let combo = 0
  let maxCombo = 0
  let charges = FIND_USAGES_CHARGES
  let hint = null // id kartice koju je istakao Find Usages
  let hintedTech = null
  let roundMisses = 0
  const stats = { pairs: 0, misses: 0, rounds: 0, findUsages: 0, flawless: 0 }
  const learned = new Map() // techId -> { name, file, code }

  function newRound() {
    round++
    layout = ROUNDS[Math.min(round, ROUNDS.length) - 1]
    const fresh = shuffle(STACK.filter((tech) => !previous.has(tech.id)))
    const reused = shuffle(STACK.filter((tech) => previous.has(tech.id)))
    const techs = [...fresh, ...reused].slice(0, layout.pairs)
    previous = new Set(techs.map((tech) => tech.id))
    cards = shuffle(
      techs.flatMap((tech) => [
        { id: nextId++, tech, kind: 'tech', state: 'hidden' },
        { id: nextId++, tech, kind: 'code', state: 'hidden' },
      ]),
    )
    open = []
    hint = null
    hintedTech = null
    roundMisses = 0
    phase = 'idle'
  }

  function closeWrong() {
    if (phase !== 'wrong') return
    for (const card of cards) if (card.state === 'wrong') card.state = 'hidden'
    open = []
    phase = 'play'
  }

  newRound()

  return {
    newRound,
    closeWrong,
    startPeek() {
      if (phase === 'idle') phase = 'peek'
    },
    endPeek() {
      if (phase === 'peek') phase = 'play'
    },
    clearHint() {
      hint = null
    },

    click(id) {
      if (phase === 'wrong') closeWrong()
      if (phase !== 'play') return []
      const card = cards.find((candidate) => candidate.id === id)
      if (!card || card.state !== 'hidden') return []

      card.state = 'open'
      open.push(card)
      if (open.length < 2) return [{ type: 'open', card }]

      const [a, b] = open
      open = []
      if (a.tech.id !== b.tech.id) {
        a.state = 'wrong'
        b.state = 'wrong'
        phase = 'wrong'
        combo = 0
        stats.misses++
        roundMisses++
        return [{ type: 'mismatch', cards: [a, b] }]
      }

      a.state = 'matched'
      b.state = 'matched'
      if (hint === a.id || hint === b.id) hint = null
      const assisted = hintedTech === a.tech.id
      const points = Math.round(PAIR_POINTS * comboMultiplier(combo) * (assisted ? 0.5 : 1))
      combo++
      maxCombo = Math.max(maxCombo, combo)
      stats.pairs++
      learned.set(a.tech.id, { name: a.tech.name, file: a.tech.file, code: a.tech.code })
      const events = [{ type: 'match', tech: a.tech, points, combo, assisted }]

      if (cards.every((candidate) => candidate.state === 'matched')) {
        phase = 'cleared'
        stats.rounds++
        const flawless = roundMisses === 0
        if (flawless) stats.flawless++
        events.push({ type: 'cleared', round, flawless, bonus: roundBonus(round) + (flawless ? FLAWLESS_BONUS : 0) })
      }
      return events
    },

    /** Alt+F7: ističe par jedine otvorene kartice. Par nađen uz pomoć vredi pola poena. */
    findUsages() {
      if (charges === 0) return { type: 'no-charges' }
      const current = open[0]
      if (phase !== 'play' || open.length !== 1) return { type: 'need-open' }
      const partner = cards.find((card) => card.tech.id === current.tech.id && card !== current)
      charges--
      stats.findUsages++
      hint = partner.id
      hintedTech = partner.tech.id
      return { type: 'hint', card: partner }
    },

    snapshot() {
      return {
        round,
        phase,
        cols: layout.cols,
        charges,
        hint,
        pairsLeft: cards.filter((card) => card.state !== 'matched').length / 2,
        pairsTotal: layout.pairs,
        cards: cards.map(({ id, tech, kind, state }) => ({ id, tech, kind, state })),
      }
    },

    summary() {
      const attempts = stats.pairs + stats.misses
      return {
        ...stats,
        maxCombo,
        accuracy: attempts === 0 ? 0 : Math.round((stats.pairs / attempts) * 100),
        learned: [...learned.values()],
      }
    },
  }
}
