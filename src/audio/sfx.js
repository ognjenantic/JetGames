/*
 * Zvuci se sintetišu preko Web Audio API-ja (kratki, "digitalni" tonovi),
 * pa nisu potrebni audio fajlovi. Novi zvuk = novi unos u SOUNDS.
 */
const SOUNDS = {
  tick: { freq: 880, duration: 0.03, type: 'square', gain: 0.05 },
  countdown: { freq: 440, duration: 0.12, type: 'sine', gain: 0.12 },
  go: { freq: 880, duration: 0.25, type: 'sine', gain: 0.12 },
  score: { freq: 660, duration: 0.08, type: 'triangle', gain: 0.1 },
  perfect: { freq: 988, duration: 0.12, type: 'triangle', gain: 0.11 },
  miss: { freq: 160, duration: 0.15, type: 'sawtooth', gain: 0.08 },
  win: { freq: 1046, duration: 0.4, type: 'triangle', gain: 0.12 },
  // Garbage Collector: pucanj, eksplozija i četiri tona marša formacije.
  shoot: { freq: 1320, duration: 0.05, type: 'square', gain: 0.025 },
  explode: { freq: 120, duration: 0.16, type: 'sawtooth', gain: 0.06 },
  march0: { freq: 98, duration: 0.07, type: 'square', gain: 0.04 },
  march1: { freq: 92, duration: 0.07, type: 'square', gain: 0.04 },
  march2: { freq: 87, duration: 0.07, type: 'square', gain: 0.04 },
  march3: { freq: 82, duration: 0.07, type: 'square', gain: 0.04 },
}

let context = null
let muted = false

function getContext() {
  // AudioContext sme da nastane tek posle prve interakcije korisnika.
  context ??= new AudioContext()
  if (context.state === 'suspended') context.resume()
  return context
}

export const sfx = {
  play(name) {
    const sound = SOUNDS[name]
    if (muted || !sound) return
    try {
      const ctx = getContext()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = sound.type
      osc.frequency.value = sound.freq
      gain.gain.setValueAtTime(sound.gain, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + sound.duration)
      osc.connect(gain).connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + sound.duration)
    } catch {
      // Zvuk nikad ne sme da sruši igru.
    }
  },
  setMuted(value) {
    muted = value
  },
}
