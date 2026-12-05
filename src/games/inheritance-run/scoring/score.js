/*
 * Obračun skora Inheritance Run-a. Brojevi su u config.scoring, ovde su formule.
 *
 *   skor = Σ nasleđivanje + sealed + Σ pozivi metoda
 *        + završna faza × build množilac + bonus za izbor faze
 *
 *   nasleđivanje      inherit.base + inherit.perTier × nivo nove klase
 *   sealed            sealed
 *   poziv metode      call[mode]          (virtual / override / base)
 *   build množilac    1 + build.perTier × nivo klase na račvanju
 *   LAUNCH            (daljina × launch.perMeter + visina × launch.perHeight) × build
 *   OBSTACLES         svaka izbegnuta prepreka obstacles.perDodge × build,
 *                     cilj (obstacles.clear + preostali HP × obstacles.perHp) × build
 *   izbor faze        fit, ako je faza ona koju statistike preporučuju (Auto() uvek jeste)
 *
 * Zašto ovako: dublja klasa vredi više i množi završnu fazu, pa se isplati graditi
 * klasu, a bonus za izbor nagrađuje čitanje LaunchPower / Durability pre račvanja.
 *
 * Skor se dodeljuje uživo (oznake u igri), a svaki poen prolazi kroz knjigu
 * (createLedger), pa je pregled na ekranu rezultata tačno zbir onoga što je igra dala.
 */

/** Kategorije pregleda, redom kojim se prikazuju. */
export const CATEGORIES = [
  { id: 'inherit', label: 'Nasleđivanje' },
  { id: 'sealed', label: 'sealed' },
  { id: 'methods', label: 'Pozivi metoda' },
  { id: 'final', label: 'Završna faza' },
  { id: 'fit', label: 'Izbor faze' },
]

export const inheritPoints = (tier, S) => S.inherit.base + S.inherit.perTier * tier
export const callPoints = (mode, S) => S.call[mode] ?? S.call.virtual
export const buildMultiplier = (tier, S) => 1 + S.build.perTier * tier
export const launchPoints = ({ meters, height }, multiplier, S) =>
  Math.round((Math.max(0, meters) * S.launch.perMeter + height * S.launch.perHeight) * multiplier)
export const dodgePoints = (count, multiplier, S) => Math.round(S.obstacles.perDodge * count * multiplier)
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
