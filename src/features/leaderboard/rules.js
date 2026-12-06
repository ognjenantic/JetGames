/*
 * Pravila globalnog leaderboard-a, zajednička za klijent i Cloudflare funkciju (functions/api/scores.js).
 * Bez React-a i bez importa iz ostatka aplikacije, da bi funkcija mogla da ga uveze.
 */

/*
 * Gornja granica skora po igri (osnovna zaštita od izmišljenih rezultata). Granice su sa velikom
 * rezervom (~5–10x najbolje realne partije), da ne odbiju pravu partiju:
 * - malloc-tower: do 240 po bloku (40 × x3, swapped 2x) + 100 po stranici, puna stranica dodaje vreme.
 * - python-snake: do 300 po paketu (100 × x3), nov rekord dužine dodaje vreme.
 * - garbage-collector: očišćen talas vraća sat na puno, partija može dugo da traje; skor se prikazuje na 6 cifara.
 * - web-stack-memory: do 300 po paru + bonus runde, očišćena runda dodaje vreme.
 * - agent-chase: očišćen lavirint vraća sat na puno; uhvaćeni agenti do 1600.
 * - query-racer: najviše 10 upita, pa kraj (`completed`).
 * - inheritance-run: kapije + beskonačna staza do isteka sata ili HP-a (~3000 za savršenu partiju).
 */
export const MAX_SCORE = {
  'malloc-tower': 250_000,
  'python-snake': 200_000,
  'garbage-collector': 999_999,
  'web-stack-memory': 200_000,
  'agent-chase': 500_000,
  'query-racer': 100_000,
  'inheritance-run': 100_000,
}

export const GAME_IDS = Object.keys(MAX_SCORE)

export const NICKNAME_MAX = 16

// Kontrolni i nevidljivi znakovi formatiranja (zero-width, smer teksta) nisu dozvoljeni u nadimku.
const FORBIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u

/** Trimuje i sažima razmake; vraća '' ako nadimak nije ispravan tip. */
export function normalizeNickname(value) {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim()
}

/** Poruka greške na srpskom, ili null ako je nadimak u redu (posle normalizeNickname). */
export function nicknameError(nickname) {
  if (!nickname) return 'Upiši nadimak.'
  if ([...nickname].length > NICKNAME_MAX) return `Nadimak može imati najviše ${NICKNAME_MAX} znakova.`
  if (FORBIDDEN.test(nickname)) return 'Nadimak sadrži nedozvoljene znakove.'
  return null
}

/** Poruka greške na srpskom, ili null ako je skor ispravan za igru. */
export function scoreError(gameId, score) {
  if (!GAME_IDS.includes(gameId)) return 'Nepoznata igra.'
  if (!Number.isInteger(score) || score < 1 || score > MAX_SCORE[gameId]) return 'Neispravan rezultat.'
  return null
}
