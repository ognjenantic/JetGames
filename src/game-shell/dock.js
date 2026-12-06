/*
 * Dok za najave i oznake (vidi createGameSession): igre gde se igrač kreće po celoj tabli
 * (zmija, kursor u lavirintu) ga drže na suprotnoj polovini od igrača.
 */

// Histereza: blizu sredine table ivica ostaje ista, da dok ne skače levo-desno.
const SWITCH_LOW = 0.42
const SWITCH_HIGH = 0.58

/** Ivica table dalje od tačke (clientY, koordinate prozora) unutar pravougaonika table. */
export function edgeAwayFrom(rect, clientY, current) {
  if (!rect || rect.height <= 0) return current
  const t = (clientY - rect.top) / rect.height
  if (t < SWITCH_LOW) return 'bottom'
  if (t > SWITCH_HIGH) return 'top'
  return current
}
