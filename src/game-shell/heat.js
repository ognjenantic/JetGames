import { useStore } from 'zustand'

// Combo bez metra (igra javlja samo broj): FEVER na ovoliko zaredom.
const FEVER_COMBO = 20

const clamp01 = (value) => Math.max(0, Math.min(1, value))

/** 0..1: koliko je igrač "zagrejan". Sa metrom po množiocu (x1 → x3), inače po broju combo-a. */
function heatOf(combo, meter) {
  if (meter) return clamp01(((meter.multiplier ?? 1) - 1) / 2)
  return clamp01(combo / FEVER_COMBO)
}

/** Zagrejanost i FEVER (najveći množilac, samo dok partija traje); koristi BoardFrame i dok. */
export function useHeat(session) {
  const heat = useStore(session, (s) => heatOf(s.combo, s.meter))
  const running = useStore(session, (s) => s.status === 'running')
  return { heat, fever: running && heat >= 1 }
}
