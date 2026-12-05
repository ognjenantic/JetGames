import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/*
 * Kvalitet grafike arkadnog sloja:
 *   'high' – pun Neon IDE (aurora, mreža poda, CRT, neon ivice koje kruže, odsjaji, bljeskovi),
 *   'lite' – za slabije računare: mirna pozadina kao ranije, statičan sjaj umesto animiranih ivica,
 *            bez CRT-a, bljeskova i zamućenja pozadine.
 * Primenjuje se klasom `gfx-lite` na korenu aplikacije (vidi kraj index.css); igre se ne menjaju.
 */

/** Prvi put (dok korisnik ne izabere): slabiji uređaj (≤ 4 jezgra ili ≤ 4 GB RAM-a) kreće u 'lite'. */
function detectQuality() {
  if (typeof navigator === 'undefined') return 'high'
  const cores = navigator.hardwareConcurrency ?? 8
  const memory = navigator.deviceMemory ?? 8
  return cores <= 4 || memory <= 4 ? 'lite' : 'high'
}

export const useGraphicsStore = create(
  persist(
    (set) => ({
      quality: detectQuality(),
      setQuality: (quality) => set({ quality }),
    }),
    { name: 'jetbrains-graphics', version: 1 },
  ),
)
