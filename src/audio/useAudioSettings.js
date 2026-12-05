import { useSyncExternalStore } from 'react'
import { getAudioSettings, subscribeAudioSettings } from './engine.js'

/** Trenutna podešavanja zvuka ({ music, sfx }), sa re-renderom kada se promene. */
export function useAudioSettings() {
  return useSyncExternalStore(subscribeAudioSettings, getAudioSettings)
}
