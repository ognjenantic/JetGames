import { useEffect } from 'react'
import { SCREEN } from '../app/store.js'
import { music } from './music.js'

const RESULTS_MUSIC_DELAY = 1.8 // s: prvo se čuje zvuk kraja partije i nabrajanje skora

/*
 * Bira muziku po ekranu: meni i leaderboard imaju svoju traku, a banner, igra i rezultat
 * traku izvučenog proizvoda (banner i rezultat mirnu verziju). Intenzitet tokom same igre
 * vodi useGameAudio u GameShell-u.
 */
export function useSoundtrack(screen, gameId) {
  useEffect(() => {
    if (screen === SCREEN.MENU || screen === SCREEN.LEADERBOARD || screen === SCREEN.SHARE || !gameId) music.play('lobby', { intensity: 1 })
    else if (screen === SCREEN.RESULTS) music.play(gameId, { intensity: 0, delay: RESULTS_MUSIC_DELAY })
    else music.play(gameId, { intensity: 0 })
  }, [screen, gameId])
}
