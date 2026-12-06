import { QUERIES } from './queries.js'

/*
 * Logika Query Racer-a, bez React-a.
 *
 * Kuca se znak po znak, tačno onako kako piše (razmaci, interpunkcija), ali
 * bez razlike između velikih i malih slova. Novi red je Enter; uvlačenje posle njega editor dodaje sam,
 * a razmaci otkucani odmah posle Enter-a se ignorišu. Pogrešan taster ne
 * pomera kursor: broji se greška i niz se prekida. Kada je ceo upit otkucan,
 * izvršava se sa Ctrl+Enter (⌘+Enter na macOS-u), kao u DataGrip-u.
 *
 * input() prima znak, '\n' za Enter ili EXECUTE, a vraća niz događaja.
 */

export const EXECUTE = 'execute'
export const MAX_MULTIPLIER = 3
const STREAK_STEP = 40 // tačnih znakova zaredom za sledeći množilac
const CHAR_POINTS = 2
export const QUERY_BONUS = 100
const CLEAN_BONUS = 50 // upit bez ijedne greške

function shuffle(list) {
  const result = [...list]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function createEngine() {
  const order = shuffle(QUERIES)
  let index = 0
  let pos = 0
  let phase = 'typing' // 'typing' | 'ready' (sve otkucano, čeka izvršavanje) | 'executed'
  let afterEnter = false // razmaci odmah posle Enter-a se ignorišu (uvlačenje je već dodato)
  let streak = 0
  let maxStreak = 0
  let typed = 0 // tačno otkucani znaci (bez automatskog uvlačenja)
  let errors = 0
  let queryErrors = 0
  const executed = []

  const query = () => order[index]
  const multiplier = () => Math.min(MAX_MULTIPLIER, 1 + Math.floor(streak / STREAK_STEP))
  // Flow metar: koliko je niza do sledećeg množioca (0..1), pun na najvećem.
  const flow = () => ({
    streak,
    multiplier: multiplier(),
    progress: multiplier() >= MAX_MULTIPLIER ? 1 : (streak % STREAK_STEP) / STREAK_STEP,
  })

  function error(expected, got) {
    errors++
    queryErrors++
    const lost = streak
    streak = 0
    return [{ type: 'error', expected, got, lost, ...flow() }]
  }

  function execute() {
    phase = 'executed'
    const clean = queryErrors === 0
    const entry = { ...query(), errors: queryErrors, ms: 6 + Math.floor(Math.random() * 60) }
    executed.push(entry)
    return [{ type: 'executed', entry, clean, points: QUERY_BONUS + (clean ? CLEAN_BONUS : 0) }]
  }

  function input(key) {
    if (phase === 'executed') return []
    const text = query().sql

    if (phase === 'ready') return key === EXECUTE ? execute() : error(EXECUTE, key)
    if (key === EXECUTE) return error(text[pos], key)
    if (key === ' ' && afterEnter) return []
    afterEnter = false

    const expected = text[pos]
    // Velika i mala slova se ne razlikuju (SQL ključne reči su ionako case insensitive); u editoru ostaje zapis iz upita.
    if (key.toLowerCase() !== expected.toLowerCase()) return error(expected, key)

    const before = multiplier()
    pos++
    typed++
    streak++
    maxStreak = Math.max(maxStreak, streak)
    const after = multiplier()
    const events = [{ type: 'correct', points: CHAR_POINTS * after, up: after > before, ...flow() }]

    if (key === '\n') {
      while (text[pos] === ' ') pos++
      afterEnter = true
    }
    if (pos >= text.length) {
      phase = 'ready'
      events.push({ type: 'ready' })
    }
    return events
  }

  /** Sledeći upit; vraća false kada su svi upiti izvršeni. */
  function next() {
    if (index + 1 >= order.length) return false
    index++
    pos = 0
    phase = 'typing'
    afterEnter = false
    queryErrors = 0
    return true
  }

  function snapshot() {
    return {
      query: query(),
      index,
      total: order.length,
      pos,
      phase,
      multiplier: multiplier(),
      typed,
      errors,
      executed: executed.length,
    }
  }

  /** elapsed: sekunde od početka partije, za brzinu kucanja. */
  function summary(elapsed) {
    return {
      queries: executed.length,
      chars: typed,
      errors,
      accuracy: accuracy(typed, errors),
      wpm: wpm(typed, elapsed),
      maxStreak,
      learned: executed.map(({ title, concept, sql }) => ({ title, concept, sql })),
    }
  }

  return { input, next, snapshot, summary }
}

export const accuracy = (typed, errors) => (typed + errors === 0 ? 100 : Math.round((typed / (typed + errors)) * 100))

// Standardna mera: pet znakova je jedna reč.
export const wpm = (typed, elapsed) => (elapsed < 1 ? 0 : Math.round(typed / 5 / (elapsed / 60)))
