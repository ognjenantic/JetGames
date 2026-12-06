/*
 * Obračun skora Inheritance Run-a. Brojevi su u config.scoring, ovde su formule.
 *
 *   skor = Σ nasleđivanje + Σ pozivi metoda + Σ čisti prolazi
 *
 *   nasleđivanje   inherit.base + inherit.perTier × nivo nove klase
 *   poziv metode   call
 *   čist prolaz    dodge.perDodge × combo množilac × brzina / dodge.refSpeed  (× 2 uz Parallel.For())
 *
 * Zašto ovako: poeni na stazi dolaze samo od izbegnutih zidova. Brže vozilo nosi više po
 * zidu, ali je staza za njega teža; oklop ne nosi poene, nego produžava vožnju. Power-upovi
 * i udarci ne nose poene, samo menjaju HP i vožnju.
 *
 * Skor se dodeljuje uživo (oznake u igri), a svaki poen prolazi kroz knjigu
 * (createLedger), pa je pregled na ekranu rezultata tačno zbir onoga što je igra dala.
 */

/** Kategorije pregleda, redom kojim se prikazuju. */
export const CATEGORIES = [
  { id: 'inherit', label: 'Nasleđivanje' },
  { id: 'methods', label: 'Pozivi metoda' },
  { id: 'dodge', label: 'Čisti prolazi' },
]

export const inheritPoints = (tier, S) => S.inherit.base + S.inherit.perTier * tier
export const speedFactor = (speed, S) => Math.round((speed / S.dodge.refSpeed) * 10) / 10
export const dodgePoints = ({ multiplier, speed, double }, S) =>
  Math.round(S.dodge.perDodge * multiplier * speedFactor(speed, S) * (double ? 2 : 1))

/**
 * Knjiga poena: beleži svaku dodelu po kategoriji. `breakdown()` je ono što ide u
 * summary (kategorije sa zbirom i brojem dodela, ukupno).
 */
export function createLedger() {
  const totals = Object.fromEntries(CATEGORIES.map((c) => [c.id, { points: 0, count: 0 }]))
  return {
    add(category, points) {
      totals[category].points += points
      totals[category].count++
      return points
    },
    breakdown() {
      const rows = CATEGORIES.map((c) => ({ ...c, ...totals[c.id] }))
      return { rows, total: rows.reduce((sum, row) => sum + row.points, 0) }
    },
  }
}
