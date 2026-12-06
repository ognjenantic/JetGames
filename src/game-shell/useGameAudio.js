import { useEffect } from 'react'
import { music } from '../audio/music.js'
import { sfx } from '../audio/sfx.js'

const URGENT_SECONDS = 10
const END_SOUND = { timeout: 'timeup', failed: 'gameover', completed: 'complete' }

/*
 * Zvuk okvira igre, isti za sve igre: muzika prati stanje sesije (odbrojavanje mirno,
 * igra puna, aktivan combo množilac dodaje melodiju, poslednjih 10 s brže, pauza prigušeno),
 * a efekti javljaju pauzu, poslednje sekunde, novi množilac i kraj partije.
 */
export function useGameAudio(session) {
  useEffect(() => {
    let previous = session.getState()
    let lastSecond = Math.ceil(previous.timeLeft)

    const sync = (state) => {
      if (state.status === 'running') {
        music.setIntensity((state.meter?.multiplier ?? 1) > 1 ? 2 : 1)
        music.setUrgent(state.timeLeft <= URGENT_SECONDS)
      } else if (state.status === 'countdown') {
        music.setIntensity(0)
      }
      music.setMuffled(state.status === 'paused')
    }
    sync(previous)

    const unsubscribe = session.subscribe((state) => {
      if (state.status !== previous.status) {
        if (state.status === 'paused') sfx.play('pause')
        else if (previous.status === 'paused' && state.status === 'running') sfx.play('resume')
        else if (state.status === 'ended') {
          sfx.play(END_SOUND[state.reason] ?? 'timeup')
          music.setMuffled(false)
          music.stop({ fade: 0.7, powerDown: true })
        }
      }

      if (state.status === 'running') {
        const second = Math.ceil(state.timeLeft)
        if (second !== lastSecond) {
          // Tik samo kada sekunda istekne, ne kada se vreme doda.
          if (second < lastSecond && second > 0 && second <= URGENT_SECONDS) sfx.play('clock', { urgent: second <= 3 })
          lastSecond = second
        }
        if (state.timeGain && state.timeGain !== previous.timeGain) sfx.play('timebonus', { reset: state.timeGain.reset })
        const multiplier = state.meter?.multiplier ?? 1
        if (multiplier > (previous.meter?.multiplier ?? 1)) sfx.play('multiplier', { level: multiplier })
      }

      if (state.status !== 'ended') sync(state)
      previous = state
    })

    return () => {
      unsubscribe()
      music.setMuffled(false)
      music.setUrgent(false)
    }
  }, [session])
}
