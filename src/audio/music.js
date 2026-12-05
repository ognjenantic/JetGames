import { audio, getAudioSettings, onUnlock } from './engine.js'
import { mtof, noise, tone } from './synth.js'
import { TRACKS } from './tracks.js'

/*
 * Sekvencer muzike: trake iz tracks.js sviraju se šesnaestinu po šesnaestinu,
 * sa rasporedom unapred (lookahead) na satu AudioContext-a, pa tajming ne zavisi od frejmova.
 *
 * Aplikacija samo kaže šta treba da svira (`music.play(id)`), koliko jako (`setIntensity`),
 * da li je kraj blizu (`setUrgent`) i da li je pauza (`setMuffled`). Promena trake ide preko
 * kratkog pretapanja; ista traka se ne pokreće ponovo. Efekti pitaju `music.key()` da bi
 * njihovi tonovi bili u tonalitetu trake koja svira.
 */

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
}
const STEPS = 16 // šesnaestina u taktu
const LOOKAHEAD = 0.14 // s unapred
const PUMP_MS = 25
const URGENT_TEMPO = 1.06
const CROSSFADE = 0.9
const DEFAULT_KEY = { root: 57, scale: 'minor' }

/* Instrumenti. `n`: { vel, dur, freq } (freq samo za tonske). */
const INSTRUMENTS = {
  kick: (a, out, t, n) => {
    tone(a, out, t, { freq: 155, to: 46, glide: 0.11, gain: 0.5 * n.vel, decay: 0.34 })
    tone(a, out, t, { freq: 2600, type: 'triangle', gain: 0.025 * n.vel, decay: 0.008 })
  },
  snare: (a, out, t, n) => {
    noise(a, out, t, { freq: 1900, q: 0.7, gain: 0.16 * n.vel, decay: 0.17, space: 0.25 })
    tone(a, out, t, { freq: 210, to: 150, glide: 0.06, type: 'triangle', gain: 0.1 * n.vel, decay: 0.07 })
  },
  chipsnare: (a, out, t, n) => {
    noise(a, out, t, { filter: 'highpass', freq: 1500, gain: 0.08 * n.vel, decay: 0.09 })
    tone(a, out, t, { freq: 330, to: 120, glide: 0.05, type: 'pulse', duty: 0.5, gain: 0.04 * n.vel, decay: 0.05 })
  },
  clap: (a, out, t, n) => {
    for (const offset of [0, 0.011, 0.022]) noise(a, out, t + offset, { freq: 1300, q: 1.1, gain: 0.09 * n.vel, decay: 0.018 })
    noise(a, out, t + 0.033, { freq: 1200, q: 0.9, gain: 0.1 * n.vel, decay: 0.15, space: 0.3 })
  },
  hat: (a, out, t, n) =>
    noise(a, out, t, { filter: 'highpass', freq: 7600, gain: 0.045 * n.vel * (0.85 + Math.random() * 0.3), decay: 0.035 }),
  openhat: (a, out, t, n) =>
    noise(a, out, t, { filter: 'highpass', freq: 6800, gain: 0.04 * n.vel, decay: 0.2, pan: 0.15 }),
  shaker: (a, out, t, n) =>
    noise(a, out, t, { freq: 5600, q: 1.6, attack: 0.008, gain: 0.03 * n.vel * (0.8 + Math.random() * 0.4), decay: 0.05, pan: -0.2 }),
  rim: (a, out, t, n) => {
    tone(a, out, t, { freq: 1650, type: 'triangle', gain: 0.045 * n.vel, decay: 0.03, space: 0.2 })
    noise(a, out, t, { freq: 3200, q: 2, gain: 0.03 * n.vel, decay: 0.015 })
  },

  bass: (a, out, t, n) => {
    const shape = { attack: 0.005, decay: 0.22, sustain: 0.45, hold: n.dur * 0.9, release: 0.06 }
    tone(a, out, t, { ...shape, freq: n.freq, type: 'sawtooth', gain: 0.1 * n.vel, filter: 1100, filterTo: 190, filterTime: 0.18, q: 3 })
    tone(a, out, t, { ...shape, freq: n.freq, type: 'sine', gain: 0.1 * n.vel })
  },
  sub: (a, out, t, n) => {
    const shape = { attack: 0.02, decay: 0.3, sustain: 0.8, hold: n.dur * 0.95, release: 0.12 }
    tone(a, out, t, { ...shape, freq: n.freq, gain: 0.16 * n.vel })
    tone(a, out, t, { ...shape, freq: n.freq * 2, type: 'triangle', gain: 0.035 * n.vel })
  },
  chipbass: (a, out, t, n) =>
    tone(a, out, t, {
      freq: n.freq,
      type: 'pulse',
      duty: 0.5,
      gain: 0.055 * n.vel,
      decay: 0.12,
      sustain: 0.6,
      hold: n.dur * 0.8,
      release: 0.03,
      filter: 2400,
    }),

  pluck: (a, out, t, n) =>
    tone(a, out, t, {
      freq: n.freq,
      type: 'triangle',
      gain: 0.065 * n.vel,
      decay: 0.24,
      filter: 3200,
      filterTo: 700,
      pan: (Math.random() - 0.5) * 0.5,
      echo: 0.3,
      space: 0.18,
    }),
  sqpluck: (a, out, t, n) =>
    tone(a, out, t, {
      freq: n.freq,
      type: 'pulse',
      duty: 0.25,
      gain: 0.03 * n.vel,
      decay: 0.13,
      filter: 3600,
      filterTo: 900,
      pan: (Math.random() - 0.5) * 0.4,
      echo: 0.25,
      space: 0.1,
    }),
  chip: (a, out, t, n) =>
    tone(a, out, t, { freq: n.freq, type: 'pulse', duty: 0.25, gain: 0.03 * n.vel, decay: 0.1, echo: 0.12 }),
  chiplead: (a, out, t, n) =>
    tone(a, out, t, {
      freq: n.freq,
      type: 'pulse',
      duty: 0.125,
      gain: 0.04 * n.vel,
      attack: 0.005,
      decay: 0.1,
      sustain: 0.7,
      hold: n.dur * 0.85,
      release: 0.04,
      vibrato: { rate: 6, depth: 10 },
      echo: 0.15,
    }),

  pad: (a, out, t, n) => {
    const shape = { attack: 0.45, decay: 0.8, sustain: 0.75, hold: n.dur, release: 1.1, filter: 1200, space: 0.55 }
    tone(a, out, t, { ...shape, freq: n.freq, type: 'sawtooth', detune: -8, gain: 0.02 * n.vel })
    tone(a, out, t, { ...shape, freq: n.freq, type: 'sawtooth', detune: 8, gain: 0.02 * n.vel })
  },
  darkpad: (a, out, t, n) => {
    const shape = { attack: 0.8, decay: 1, sustain: 0.8, hold: n.dur, release: 1.4, filter: 700, q: 2, space: 0.7 }
    tone(a, out, t, { ...shape, freq: n.freq, type: 'sawtooth', detune: -10, gain: 0.024 * n.vel })
    tone(a, out, t, { ...shape, freq: n.freq / 2, type: 'triangle', gain: 0.03 * n.vel })
  },
  keys: (a, out, t, n) => {
    tone(a, out, t, { freq: n.freq, gain: 0.05 * n.vel, attack: 0.006, decay: 1.3, space: 0.35, echo: 0.08 })
    tone(a, out, t, { freq: n.freq * 2, detune: 6, gain: 0.012 * n.vel, decay: 0.35 })
    tone(a, out, t, { freq: n.freq, type: 'triangle', gain: 0.018 * n.vel, decay: 0.5, filter: 1800 })
  },
  bell: (a, out, t, n) => {
    tone(a, out, t, { freq: n.freq, gain: 0.045 * n.vel, decay: 1.4, space: 0.45, echo: 0.25 })
    tone(a, out, t, { freq: n.freq * 2.76, gain: 0.01 * n.vel, decay: 0.4 })
  },
  lead: (a, out, t, n) => {
    const shape = { attack: 0.012, decay: 0.2, sustain: 0.65, hold: n.dur * 0.9, release: 0.14, echo: 0.3, space: 0.2 }
    tone(a, out, t, { ...shape, freq: n.freq, type: 'pulse', duty: 0.3, gain: 0.04 * n.vel, filter: 3400, vibrato: { rate: 5.5, depth: 12 } })
    tone(a, out, t, { ...shape, freq: n.freq, type: 'sawtooth', detune: 9, gain: 0.016 * n.vel, filter: 2600 })
  },
}

/* Harmonija: stupnjevi lestvice u MIDI note. */

function degreeToMidi(track, degree) {
  const scale = SCALES[track.scale]
  const octave = Math.floor(degree / 7)
  return track.root + 12 * octave + scale[((degree % 7) + 7) % 7]
}

function chordDegrees(track, root) {
  return track.seventh ? [root, root + 2, root + 4, root + 6] : [root, root + 2, root + 4]
}

/** i-ti ton akorda, preko više oktava (za tri tona: 3 je prima oktavu više). */
function chordTone(track, root, index) {
  const tones = chordDegrees(track, root)
  return tones[index % tones.length] + 7 * Math.floor(index / tones.length)
}

/* Stanje. */

const wish = { intensity: 1, urgent: false, muffled: false }
let wanted = null // traka koju aplikacija želi (pamti se i pre prve interakcije)
let player = null // traka koja svira
let pendingTimer = 0

const stepDuration = (p) => 60 / (p.track.bpm * (p.urgent ? URGENT_TEMPO : 1)) / 4

function scheduleStep(a, p, step, time) {
  // Promene intenziteta ulaze na pola takta, da slojevi ne upadaju usred fraze.
  if (step % 8 === 0) {
    p.level = wish.intensity
    p.urgent = wish.urgent
  }
  const { track } = p
  const s = step % STEPS
  const bar = Math.floor(step / STEPS)
  const chord = track.chords[bar % track.chords.length]
  const dur = stepDuration(p)
  const at = s % 2 ? time + (track.swing ?? 0) * dur : time

  for (const layer of track.layers) {
    if (p.level < (layer.min ?? 0) || p.level > (layer.max ?? 9)) continue
    if (layer.urgent && !p.urgent) continue
    const bars = Array.isArray(layer.pattern) ? layer.pattern : [layer.pattern]
    const pattern = bars[bar % bars.length]
    const symbol = pattern[s]
    if (symbol === '.' || symbol === '-' || symbol === undefined) continue
    let length = 1
    while (pattern[s + length] === '-') length++
    const play = INSTRUMENTS[layer.inst]
    const vel = (symbol === 'o' ? 0.55 : symbol === 'X' ? 1.25 : 1) * (layer.vol ?? 1)
    const note = { vel, dur: length * dur }

    if (!layer.mode) {
      play(a, p.out, at, note)
      continue
    }
    const value = parseInt(symbol, 36)
    let degrees
    if (layer.mode === 'stack') degrees = chordDegrees(track, chord)
    else if (layer.mode === 'chord') degrees = [chordTone(track, chord, value)]
    else degrees = [value]
    for (const degree of degrees) {
      const midi = degreeToMidi(track, degree) + 12 * (layer.octave ?? 0)
      play(a, p.out, at, { ...note, freq: mtof(midi) })
    }
  }
}

function pump() {
  const a = audio()
  const p = player
  if (!a || !p) return
  const now = a.ctx.currentTime
  // Zaostatak (npr. posle suspendovanog konteksta): nastavlja se od sada, bez naleta nota.
  if (p.next < now - 0.2) p.next = now + 0.03
  const silent = !getAudioSettings().music
  while (p.next < now + LOOKAHEAD) {
    if (silent) {
      if (p.step % 8 === 0) p.level = wish.intensity
    } else {
      scheduleStep(a, p, p.step, p.next)
    }
    p.next += stepDuration(p)
    p.step++
  }
}

function start(id) {
  const a = audio()
  const track = TRACKS[id]
  if (!a || !track) return
  const now = a.ctx.currentTime
  const out = a.ctx.createGain()
  out.gain.setValueAtTime(0.0001, now)
  out.gain.exponentialRampToValueAtTime(1, now + 0.5)
  const filter = a.ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 20000
  out.connect(filter).connect(a.musicBus)
  a.delay.delayTime.setTargetAtTime((60 / track.bpm) * (track.echo ?? 0.75), now, 0.05)

  player = { id, track, out, filter, step: 0, next: now + 0.05, level: wish.intensity, urgent: wish.urgent }
  player.timer = setInterval(pump, PUMP_MS)
  pump()
}

function release(fade, powerDown) {
  clearTimeout(pendingTimer)
  const p = player
  if (!p) return
  player = null
  clearInterval(p.timer)
  const a = audio()
  if (!a) return
  const now = a.ctx.currentTime
  p.out.gain.cancelScheduledValues(now)
  p.out.gain.setValueAtTime(Math.max(0.0001, p.out.gain.value), now)
  p.out.gain.exponentialRampToValueAtTime(0.0001, now + fade)
  // "Gašenje mašine": filter se zatvara dok traka utihne.
  if (powerDown) p.filter.frequency.exponentialRampToValueAtTime(140, now + fade)
  setTimeout(() => p.out.disconnect(), (fade + 3) * 1000)
}

function applyMuffle() {
  const a = audio()
  if (!a) return
  const now = a.ctx.currentTime
  a.musicFilter.frequency.setTargetAtTime(wish.muffled ? 650 : 20000, now, wish.muffled ? 0.08 : 0.2)
  a.duck.gain.setTargetAtTime(wish.muffled ? 0.55 : 1, now, 0.12)
}

import.meta.hot?.dispose(() => release(0.05))

onUnlock(() => {
  applyMuffle()
  if (wanted && !player) start(wanted)
})

export const music = {
  /** Pušta traku (id iz tracks.js). Ista traka se ne pokreće ponovo, samo menja intenzitet. */
  play(id, { intensity = 1, delay = 0 } = {}) {
    wish.intensity = intensity
    if (player?.id === id) return
    clearTimeout(pendingTimer)
    wanted = id
    if (!audio()) return // kreće sama posle prve interakcije
    release(CROSSFADE)
    if (delay > 0) {
      pendingTimer = setTimeout(() => {
        if (wanted === id && !player) start(id)
      }, delay * 1000)
    } else {
      start(id)
    }
  },

  /** Zaustavlja muziku; `powerDown` zatvara filter, kao da se mašina gasi (kraj partije). */
  stop({ fade = CROSSFADE, powerDown = false } = {}) {
    wanted = null
    release(fade, powerDown)
  },

  setIntensity(level) {
    wish.intensity = level
  },

  setUrgent(urgent) {
    wish.urgent = urgent
  },

  /** Pauza: muzika ide kao iza zida (lowpass) i tiše. */
  setMuffled(muffled) {
    if (wish.muffled === muffled) return
    wish.muffled = muffled
    applyMuffle()
  },

  /** Tonalitet trake koja svira (ili koja je tražena), za tonske efekte. */
  key() {
    const track = player?.track ?? TRACKS[wanted]
    return track ? { root: track.root, scale: track.scale } : DEFAULT_KEY
  },
}
