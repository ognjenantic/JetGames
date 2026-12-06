/*
 * Obračun skora Inheritance Run-a. Brojevi su u config.scoring, ovde su formule.
 *
 *   skor = Σ nasleđivanje + Σ pozivi metoda + staza × build množilac
 *
 *   nasleđivanje      inherit.base + inherit.perTier × nivo nove klase
 *   poziv metode      call
 *   build množilac    1 + build.perTier × nivo klase na početku staze
 *   čist prolaz       obstacles.perDodge × combo množilac × build
 *   pickup            obstacles.perPickup × build
 *   probijena kocka   obstacles.perSmash × build (uteha: udarac odnosi HP i prekida combo)
 *   cilj              (obstacles.clear + preostali HP × obstacles.perHp) × build
 *
 * Zašto ovako: dublja klasa vredi više i množi celu stazu, a na stazi se najviše
 * dobija izbegavanjem zidova zaredom (combo) i stizanjem do cilja sa što više HP-a.
 *
 * Skor se dodeljuje uživo (oznake u igri), a svaki poen prolazi kroz knjigu
 * (createLedger), pa je pregled na ekranu rezultata tačno zbir onoga što je igra dala.
 */

/** Kategorije pregleda, redom kojim se prikazuju. */
export const CATEGORIES = [
  { id: 'inherit', label: 'Nasleđivanje' },
  { id: 'methods', label: 'Pozivi metoda' },
  { id: 'dodge', label: 'Čisti prolazi' },
  { id: 'final', label: 'Staza' },
]

export const inheritPoints = (tier, S) => S.inherit.base + S.inherit.perTier * tier
export const buildMultiplier = (tier, S) => 1 + S.build.perTier * tier
export const dodgePoints = (combo, multiplier, S) => Math.round(S.obstacles.perDodge * combo * multiplier)
export const pickupPoints = (multiplier, S) => Math.round(S.obstacles.perPickup * multiplier)
export const smashPoints = (multiplier, S) => Math.round(S.obstacles.perSmash * multiplier)
export const clearPoints = (hp, multiplier, S) => Math.round((S.obstacles.clear + hp * S.obstacles.perHp) * multiplier)

/**
 * Knjiga poena: beleži svaku dodelu po kategoriji. `breakdown()` je ono što ide u
 * summary (kategorije sa zbirom i brojem dodela, ukupno, množilac).
 */
export function createLedger() {
  const totals = Object.fromEntries(CATEGORIES.map((c) => [c.id, { points: 0, count: 0 }]))
  let multiplier = 1
  return {
    add(category, points) {
      totals[category].points += points
      totals[category].count++
      return points
    },
    setMultiplier(value) {
      multiplier = value
    },
    breakdown() {
      const rows = CATEGORIES.map((c) => ({ ...c, ...totals[c.id] }))
      return { rows, total: rows.reduce((sum, row) => sum + row.points, 0), multiplier }
    },
  }
}
