import { useSyncExternalStore } from 'react'

/** Prati CSS media upit (npr. '(orientation: portrait)'); bez matchMedia vraća false. */
export function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia?.(query)
      list?.addEventListener('change', onChange)
      return () => list?.removeEventListener('change', onChange)
    },
    () => window.matchMedia?.(query).matches ?? false,
  )
}

/** Telefon ili tablet: glavni pokazivač je prst. */
export const TOUCH_QUERY = '(pointer: coarse)'
/** Uspravan ekran (telefon u ruci). */
export const PORTRAIT_QUERY = '(orientation: portrait)'
