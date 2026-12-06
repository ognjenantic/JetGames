import { audio, getAudioSettings } from './engine.js'
import { music } from './music.js'
import { mtof, noise, tone } from './synth.js'

/*
 * Zvučni efekti, sintetisani preko Web Audio API-ja (bez audio fajlova).
 * Novi zvuk = nova funkcija u SOUNDS: `(k, options) => ...`, gde `k` daje
 * `tone(params, at)`, `noise(params, at)` (vidi synth.js) i `note(step, octave)`.
 *
 * Tonski efekti (poeni, combo, fanfare) ne koriste fiksne frekvencije nego `note`:
 * stupanj pentatonike u tonalitetu trake koja upravo svira, pa se uvek uklapaju u muziku.
 * Uzastopni pogoci penju se po lestvici (`step` = combo).
 */

const PENTATONIC = {
  major: [0, 2, 4, 7, 9],
  minor: [0, 3, 5, 7, 10],
  dorian: [0, 3, 5, 7, 9],
}

const MARCH = [98, 92.5, 87.3, 82.4] // četiri tona marša formacije (G, F#, F, E), kao u klasičnim arkadama

const fanfare = (k, steps, gap, { duty = 0.25, gain = 0.045, octave = 0 } = {}, start = 0) =>
  steps.forEach((step, i) =>
    k.tone({ freq: k.note(step, octave), type: 'pulse', duty, gain, decay: 0.12, filter: 4200 }, start + i * gap),
  )

const chord = (k, steps, at, { gain = 0.055, decay = 0.9, octave = 0 } = {}) =>
  steps.forEach((step) => {
    k.tone({ freq: k.note(step, octave), type: 'triangle', gain, decay, space: 0.4 }, at)
    k.tone({ freq: k.note(step, octave + 1), gain: gain * 0.4, decay: decay * 0.6 }, at)
  })

const explosion = (k, big = false) => {
  k.noise({ filter: 'lowpass', freq: 3200, to: 150, gain: big ? 0.24 : 0.15, decay: big ? 0.45 : 0.22 })
  k.tone({ freq: 150, to: 42, glide: 0.16, gain: big ? 0.22 : 0.16, decay: big ? 0.3 : 0.18 })
}

export const SOUNDS = {
  /* Interfejs. */
  hover: (k) => k.tone({ freq: 2300, type: 'triangle', gain: 0.016, decay: 0.022 }),
  click: (k) => {
    k.tone({ freq: 1250, to: 820, glide: 0.04, type: 'triangle', gain: 0.07, decay: 0.06 })
    k.noise({ filter: 'highpass', freq: 4000, gain: 0.022, decay: 0.012 })
  },
  tab: (k) => {
    k.tone({ freq: 1500, type: 'triangle', gain: 0.05, decay: 0.04 })
    k.tone({ freq: 2250, type: 'triangle', gain: 0.035, decay: 0.05 }, 0.025)
  },
  toggle: (k, { on = true } = {}) => {
    const [first, second] = on ? [660, 990] : [990, 660]
    k.tone({ freq: first, gain: 0.07, decay: 0.07 })
    k.tone({ freq: second, gain: 0.07, decay: 0.1 }, 0.065)
  },
  pause: (k) => {
    k.tone({ freq: k.note(4), type: 'triangle', gain: 0.08, decay: 0.12 })
    k.tone({ freq: k.note(0), type: 'triangle', gain: 0.08, decay: 0.2 }, 0.08)
    k.noise({ freq: 1800, to: 400, gain: 0.03, decay: 0.2 })
  },
  resume: (k) => {
    k.tone({ freq: k.note(0), type: 'triangle', gain: 0.08, decay: 0.1 })
    k.tone({ freq: k.note(4), type: 'triangle', gain: 0.08, decay: 0.18 }, 0.07)
    k.noise({ freq: 400, to: 1800, gain: 0.03, decay: 0.16 })
  },
  type: (k) => {
    k.noise({ freq: 2600 + Math.random() * 1200, q: 2.5, gain: 0.045, decay: 0.016 })
    k.tone({ freq: 150 + Math.random() * 50, type: 'triangle', gain: 0.03, decay: 0.02 })
  },
  enter: (k) => {
    k.noise({ freq: 1700, q: 2, gain: 0.06, decay: 0.03 })
    k.tone({ freq: 115, type: 'triangle', gain: 0.06, decay: 0.05 })
  },
  save: (k) => {
    k.tone({ freq: k.note(4, 1), gain: 0.07, decay: 0.2 })
    k.tone({ freq: k.note(7, 1), gain: 0.07, decay: 0.45, space: 0.25 }, 0.08)
  },
  // Prelaz između ekrana.
  whoosh: (k) => {
    k.noise({ freq: 350, to: 2200, glide: 0.3, q: 1.2, attack: 0.12, gain: 0.05, decay: 0.32 })
    k.tone({ freq: 300, to: 620, glide: 0.3, gain: 0.03, decay: 0.3 })
  },

  /* Slot bubanj. */
  spin: (k) => {
    k.tone({ freq: 190, to: 70, glide: 0.08, type: 'triangle', gain: 0.16, decay: 0.12 })
    k.noise({ filter: 'lowpass', freq: 900, gain: 0.08, decay: 0.06 })
    k.noise({ freq: 400, to: 2800, glide: 0.4, q: 1.4, attack: 0.12, gain: 0.06, decay: 0.35 })
    fanfare(k, [0, 2, 4, 7], 0.045, { gain: 0.03 })
  },
  tick: (k, { speed = 0 } = {}) => {
    const gain = 0.03 + Math.min(1, 1 / (1 + speed)) * 0.03
    k.tone({ freq: 1800 + Math.random() * 250, type: 'triangle', gain, decay: 0.018 })
    k.noise({ filter: 'highpass', freq: 5000, gain: gain * 0.5, decay: 0.008 })
  },
  brake: (k) => k.noise({ freq: 1600, to: 300, q: 2, gain: 0.07, decay: 0.28 }),
  // Turbo spin: motor zaurla naviše, nalet vazduha i brzi triler u tonalitetu, pa udarac kad bubanj stane.
  turbo: (k, { duration = 0.45 } = {}) => {
    k.tone({ freq: 90, to: 1300, glide: duration * 0.85, type: 'sawtooth', filter: 500, filterTo: 5200, filterTime: duration * 0.85, q: 4, gain: 0.07, attack: 0.02, decay: duration })
    k.tone({ freq: 45, to: 650, glide: duration * 0.85, type: 'square', filter: 900, gain: 0.03, decay: duration * 0.9 })
    k.noise({ filter: 'highpass', freq: 700, to: 7000, glide: duration * 0.8, gain: 0.07, attack: duration * 0.4, decay: duration * 0.5 })
    fanfare(k, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], (duration * 0.8) / 10, { octave: 1, gain: 0.028 })
    // Udarac: bubanj "lupi" u mesto.
    k.tone({ freq: 170, to: 52, glide: 0.08, gain: 0.2, decay: 0.16 }, duration)
    k.noise({ filter: 'lowpass', freq: 1400, to: 200, gain: 0.09, decay: 0.1 }, duration)
    k.tone({ freq: 2600, type: 'triangle', gain: 0.03, decay: 0.03 }, duration)
  },
  reveal: (k) => {
    k.noise({ freq: 800, to: 4200, glide: 0.4, q: 1.2, attack: 0.2, gain: 0.04, decay: 0.45 })
    ;[0, 2, 4, 5, 7].forEach((step, i) => {
      k.tone({ freq: k.note(step), type: 'triangle', gain: 0.06, decay: 1.1, space: 0.5 }, i * 0.05)
      k.tone({ freq: k.note(step, 1), gain: 0.025, decay: 0.6 }, i * 0.05)
    })
  },
  // Arkadni "jackpot": brz arpeđo naviše pa akord.
  jackpot: (k) => {
    fanfare(k, [0, 2, 4, 5, 7, 9], 0.06, { octave: 1 })
    chord(k, [5, 7, 9], 0.36, { gain: 0.045 })
  },
  banner: (k) => SOUNDS.whoosh(k),

  /* Slot aparat sa tri bubnja. */
  powerOn: (k) => {
    k.noise({ filter: 'lowpass', freq: 200, to: 6000, glide: 0.5, gain: 0.06, attack: 0.3, decay: 0.3 })
    k.tone({ freq: 60, to: 240, glide: 0.4, type: 'sawtooth', filter: 800, gain: 0.05, decay: 0.45 })
    fanfare(k, [0, 2, 4, 5, 7, 9, 10, 12], 0.04, { gain: 0.04 })
  },
  lever: (k) => {
    k.noise({ filter: 'lowpass', freq: 1200, gain: 0.1, decay: 0.05 })
    k.tone({ freq: 180, to: 80, glide: 0.06, type: 'triangle', gain: 0.14, decay: 0.08 })
    // Opruga: brzo treperenje koje se gasi.
    k.tone({ freq: 420, to: 260, glide: 0.25, type: 'triangle', gain: 0.03, decay: 0.3, vibrato: { rate: 28, depth: 60 } }, 0.05)
  },
  reelStop: (k, { reel = 0 } = {}) => {
    k.tone({ freq: 140 + reel * 30, to: 60, glide: 0.07, gain: 0.18, decay: 0.12 })
    k.noise({ filter: 'lowpass', freq: 700, gain: 0.06, decay: 0.05 })
    k.tone({ freq: 2400 + reel * 400, type: 'triangle', gain: 0.03, decay: 0.03 }, 0.01)
  },
  anticipation: (k, { duration = 1.5 } = {}) => {
    k.noise({ freq: 400, to: 5000, glide: duration, q: 1.5, gain: 0.05, attack: duration * 0.9, decay: 0.15 })
    const from = k.note(0, -1)
    k.tone({ freq: from, to: from * 4, glide: duration, type: 'sawtooth', filter: 2200, gain: 0.03, attack: duration * 0.5, decay: 0.2, sustain: 1, hold: duration, release: 0.1, vibrato: { rate: 7, depth: 25 } })
  },
  nearMiss: (k) =>
    [3, 2, 1].forEach((step, i) => k.tone({ freq: k.note(step), type: 'pulse', duty: 0.5, gain: 0.04, decay: 0.1, filter: 2000 }, i * 0.08)),
  coins: (k, { count = 10 } = {}) => {
    let at = 0
    for (let i = 0; i < count; i++) {
      k.tone({ freq: 2200 + Math.random() * 1400, type: 'triangle', gain: 0.035, decay: 0.08 }, at)
      k.tone({ freq: 4400 + Math.random() * 1000, gain: 0.012, decay: 0.05 }, at)
      at += 0.03 + Math.random() * 0.07
    }
  },

  /* Okvir igre. */
  countdown: (k, { n = 3 } = {}) => {
    const step = 3 - n
    k.tone({ freq: k.note(step), type: 'triangle', gain: 0.12, decay: 0.2 })
    k.tone({ freq: k.note(step, 1), gain: 0.04, decay: 0.1 })
  },
  countdown3: (k) => SOUNDS.countdown(k, { n: 3 }),
  countdown2: (k) => SOUNDS.countdown(k, { n: 2 }),
  countdown1: (k) => SOUNDS.countdown(k, { n: 1 }),
  go: (k) => {
    for (const step of [0, 2, 4, 5]) {
      const freq = k.note(step, 1)
      k.tone({ freq: freq * 0.94, to: freq, glide: 0.05, type: 'pulse', duty: 0.25, gain: 0.035, attack: 0.01, decay: 0.2, sustain: 0.5, hold: 0.25, release: 0.2, filter: 4000 })
      k.tone({ freq: freq / 2, type: 'triangle', gain: 0.04, decay: 0.5, space: 0.3 })
    }
    k.noise({ freq: 600, to: 4000, glide: 0.2, gain: 0.04, decay: 0.3 })
  },
  clock: (k, { urgent = false } = {}) => {
    k.tone({ freq: urgent ? 1600 : 1150, type: 'triangle', gain: urgent ? 0.12 : 0.085, decay: 0.045 })
    k.tone({ freq: urgent ? 3200 : 2300, gain: 0.018, decay: 0.02 })
  },
  // Dobijeno vreme: brzi tik-tak naviše i zvonce; reset tajmera (pun sat) ima dužu fanfaru.
  timebonus: (k, { reset = false } = {}) => {
    const ticks = reset ? 6 : 3
    for (let i = 0; i < ticks; i++) {
      k.tone({ freq: 1150 + i * 140, type: 'triangle', gain: 0.06, decay: 0.035 }, i * 0.045)
    }
    const at = ticks * 0.045
    fanfare(k, reset ? [0, 2, 4, 7, 9] : [2, 4, 7], 0.05, { octave: 1, gain: 0.04 }, at)
    k.tone({ freq: k.note(reset ? 10 : 7, 1), gain: 0.035, decay: 0.6, space: 0.4 }, at + (reset ? 0.25 : 0.15))
  },
  timeup: (k) => {
    const horn = { type: 'sawtooth', attack: 0.012, decay: 0.3, sustain: 0.6, release: 0.12, filter: 1600, gain: 0.07 }
    k.tone({ ...horn, freq: k.note(2, -1), hold: 0.16 })
    k.tone({ ...horn, freq: k.note(0, -1), hold: 0.4 }, 0.2)
    k.tone({ freq: k.note(0, -2), type: 'pulse', duty: 0.5, gain: 0.035, decay: 0.3, sustain: 0.5, hold: 0.4, release: 0.15, filter: 900 }, 0.2)
  },
  gameover: (k) => {
    ;[4, 3, 1].forEach((step, i) =>
      k.tone({ freq: k.note(step), type: 'pulse', duty: 0.5, gain: 0.045, decay: 0.14, filter: 2200 }, i * 0.13),
    )
    const last = k.note(0)
    k.tone({ freq: last, to: last * 0.7, glide: 0.6, type: 'pulse', duty: 0.5, gain: 0.05, attack: 0.01, decay: 0.3, sustain: 0.6, hold: 0.35, release: 0.3, filter: 2000 }, 0.39)
  },
  complete: (k) => {
    fanfare(k, [0, 2, 4, 5], 0.07)
    chord(k, [5, 7, 9], 0.28)
    k.tone({ freq: k.note(10, 1), gain: 0.03, decay: 0.5, space: 0.4 }, 0.34)
  },
  clear: (k) => SOUNDS.complete(k),
  win: (k) => SOUNDS.complete(k),
  announce: (k, { danger = false } = {}) => {
    if (danger) {
      k.noise({ freq: 3000, to: 500, glide: 0.25, q: 1.5, gain: 0.04, decay: 0.28 })
      k.tone({ freq: 900, to: 260, glide: 0.25, type: 'sawtooth', filter: 1400, gain: 0.03, decay: 0.28 })
      return
    }
    k.noise({ freq: 500, to: 3200, glide: 0.2, q: 1.5, attack: 0.15, gain: 0.04, decay: 0.25 })
    k.tone({ freq: 400, to: 1200, glide: 0.2, gain: 0.022, decay: 0.25 })
  },
  multiplier: (k, { level = 1.5 } = {}) => {
    const base = Math.max(0, Math.round((level - 1) * 4))
    fanfare(k, [base, base + 2, base + 4], 0.045, { octave: 1, gain: 0.04 })
    k.tone({ freq: k.note(base + 5, 1), gain: 0.03, decay: 0.35, space: 0.3 }, 0.13)
  },
  // FEVER / veliki combo: brzi trileri naviše.
  fever: (k) => {
    fanfare(k, [2, 4, 5, 7, 5, 7, 10], 0.045, { octave: 1, gain: 0.04 })
    k.noise({ freq: 1000, to: 5000, glide: 0.3, gain: 0.03, decay: 0.35 })
  },

  /* Pogoci i greške (zajedničko za igre). */
  score: (k, { step = 0 } = {}) => {
    const s = step % 10
    k.tone({ freq: k.note(s), type: 'triangle', gain: 0.11, decay: 0.16 })
    k.tone({ freq: k.note(s, 1), gain: 0.04, decay: 0.08 })
  },
  good: (k, { step = 0 } = {}) => {
    k.tone({ freq: k.note(step % 10), type: 'triangle', gain: 0.075, decay: 0.14, filter: 2500 })
  },
  great: (k, { step = 0 } = {}) => {
    const s = (step % 10) + 1
    k.tone({ freq: k.note(s), type: 'triangle', gain: 0.09, decay: 0.18 })
    k.tone({ freq: k.note(s, 1), gain: 0.035, decay: 0.12 })
  },
  perfect: (k, { step = 0 } = {}) => {
    const s = (step % 10) + 2
    k.tone({ freq: k.note(s), type: 'triangle', gain: 0.1, decay: 0.22 })
    k.tone({ freq: k.note(s, 1), gain: 0.04, decay: 0.3, space: 0.2 })
    k.tone({ freq: k.note(s + 2, 2), gain: 0.02, decay: 0.15 }, 0.03)
  },
  miss: (k) => {
    k.tone({ freq: 190, to: 110, glide: 0.12, type: 'triangle', gain: 0.13, decay: 0.16 })
    k.noise({ filter: 'lowpass', freq: 700, gain: 0.05, decay: 0.07 })
  },
  error: (k) => {
    k.tone({ freq: 233, type: 'square', gain: 0.035, decay: 0.09, filter: 1600 })
    k.tone({ freq: 247, type: 'square', gain: 0.035, decay: 0.09, filter: 1600 })
  },
  hurt: (k) => {
    k.noise({ filter: 'lowpass', freq: 2400, to: 180, gain: 0.16, decay: 0.35 })
    k.tone({ freq: 320, to: 55, glide: 0.3, type: 'sawtooth', gain: 0.08, decay: 0.3, filter: 1500 })
  },
  crash: (k) => {
    SOUNDS.hurt(k)
    k.tone({ freq: 110, to: 38, glide: 0.25, gain: 0.25, decay: 0.38 })
    k.noise({ freq: 600, q: 0.8, gain: 0.08, decay: 0.12 }, 0.02)
  },

  /* Ekran sa rezultatom. */
  tally: (k, { duration = 1.1 } = {}) => {
    const ticks = 12
    for (let i = 1; i <= ticks; i++) {
      // Tik u trenutku kada brojač (ease-out) pređe i/12 konačnog skora.
      const at = (1 - (1 - i / ticks) ** (1 / 3)) * duration
      k.tone({ freq: k.note(i), type: 'triangle', gain: 0.04, decay: 0.03 }, at)
    }
    k.tone({ freq: k.note(10), gain: 0.06, decay: 0.6, space: 0.3 }, duration)
    k.tone({ freq: k.note(5), type: 'triangle', gain: 0.05, decay: 0.4 }, duration)
  },
  record: (k) => {
    SOUNDS.complete(k)
    fanfare(k, [5, 6, 7, 8, 9, 10, 11, 12], 0.035, { octave: 1, gain: 0.03 })
    k.noise({ filter: 'highpass', freq: 5000, gain: 0.035, decay: 0.9 }, 0.28)
  },

  /* Query Racer. */
  ready: (k) => {
    k.tone({ freq: k.note(4, 1), gain: 0.06, decay: 0.5, space: 0.2 })
    k.tone({ freq: k.note(7, 1), gain: 0.05, decay: 0.6, space: 0.2 }, 0.07)
  },
  execute: (k) => {
    k.noise({ freq: 800, to: 4000, glide: 0.18, gain: 0.04, decay: 0.18 })
    ;[0, 2, 4, 7].forEach((step, i) => k.tone({ freq: k.note(step), type: 'triangle', gain: 0.06, decay: 0.2 }, 0.04 + i * 0.05))
    k.tone({ freq: k.note(9), gain: 0.05, decay: 0.5, space: 0.3 }, 0.24)
  },

  /* Web Stack Memory. */
  flip: (k) => {
    k.noise({ freq: 3000, to: 1200, glide: 0.05, q: 1.2, attack: 0.003, gain: 0.07, decay: 0.06 })
    k.tone({ freq: 900, type: 'triangle', gain: 0.025, decay: 0.02 }, 0.02)
  },
  deal: (k, { cards = 6 } = {}) => {
    for (let i = 0; i < cards; i++) {
      k.noise({ freq: 2800 + Math.random() * 600, to: 1100, glide: 0.04, q: 1.2, gain: 0.04, decay: 0.05 }, i * 0.04)
    }
  },
  match: (k, { step = 0 } = {}) => {
    const s = step % 8
    k.tone({ freq: k.note(s, 1), gain: 0.07, decay: 0.45, space: 0.25 })
    k.tone({ freq: k.note(s + 2, 1), gain: 0.06, decay: 0.6, space: 0.25 }, 0.07)
    k.tone({ freq: k.note(s), type: 'triangle', gain: 0.03, decay: 0.2 })
  },
  mismatch: (k) => {
    k.tone({ freq: k.note(1, -1), type: 'triangle', gain: 0.08, decay: 0.12 })
    k.tone({ freq: k.note(0, -1), type: 'triangle', gain: 0.08, decay: 0.18, filter: 1200 }, 0.1)
  },
  usages: (k) => {
    k.tone({ freq: 500, to: 2400, glide: 0.35, gain: 0.03, decay: 0.4 })
    ;[5, 7, 9, 11].forEach((step, i) => k.tone({ freq: k.note(step), gain: 0.03, decay: 0.25, space: 0.4 }, 0.08 + i * 0.06))
  },

  /* Garbage Collector. */
  shoot: (k) => k.tone({ freq: 1500, to: 300, glide: 0.1, type: 'square', gain: 0.042, decay: 0.09, filter: 5000 }),
  explode: (k, { big = false } = {}) => explosion(k, big),
  march: (k, { step = 0 } = {}) => {
    const freq = MARCH[step % MARCH.length]
    k.tone({ freq, type: 'triangle', gain: 0.17, decay: 0.1 })
    k.tone({ freq, type: 'square', gain: 0.03, decay: 0.06, filter: 600 })
  },
  march0: (k) => SOUNDS.march(k, { step: 0 }),
  march1: (k) => SOUNDS.march(k, { step: 1 }),
  march2: (k) => SOUNDS.march(k, { step: 2 }),
  march3: (k) => SOUNDS.march(k, { step: 3 }),
  powerup: (k) => {
    fanfare(k, [0, 2, 4, 5, 7], 0.04, { octave: 1 })
    k.tone({ freq: k.note(9, 1), gain: 0.035, decay: 0.4, space: 0.3 }, 0.2)
  },
  powerdown: (k) =>
    [4, 2, 0].forEach((step, i) => k.tone({ freq: k.note(step), type: 'triangle', gain: 0.05, decay: 0.08 }, i * 0.06)),
  alarm: (k) => {
    const siren = { type: 'sawtooth', filter: 2000, gain: 0.075, attack: 0.01, decay: 0.1, sustain: 0.8, hold: 0.13, release: 0.04 }
    ;[520, 780, 520, 780].forEach((freq, i) => k.tone({ ...siren, freq }, i * 0.16))
  },
  shield: (k) => {
    k.noise({ filter: 'highpass', freq: 3500, gain: 0.09, decay: 0.3 })
    k.tone({ freq: 2600, gain: 0.04, decay: 0.3 })
    k.tone({ freq: 3500, gain: 0.03, decay: 0.25 }, 0.02)
  },
  ufo: (k) => {
    for (let i = 0; i < 8; i++) k.tone({ freq: i % 2 ? 880 : 640, gain: 0.03, attack: 0.02, decay: 0.07 }, i * 0.06)
  },
  bigkill: (k) => {
    explosion(k, true)
    fanfare(k, [4, 7, 9], 0.06, { gain: 0.05 })
  },
  fullgc: (k) => {
    k.tone({ freq: 1600, to: 80, glide: 0.5, type: 'sawtooth', filter: 3000, filterTo: 300, gain: 0.06, decay: 0.55 })
    k.noise({ filter: 'lowpass', freq: 4000, to: 100, gain: 0.18, decay: 0.6 })
  },
  crumble: (k) => k.noise({ freq: 900, q: 1, gain: 0.04, decay: 0.05 }),
  catch: (k) => {
    k.tone({ freq: k.note(7, 1), gain: 0.07, decay: 0.25, space: 0.2 })
    k.tone({ freq: k.note(9, 1), type: 'triangle', gain: 0.04, decay: 0.15 }, 0.04)
  },

  /* Agent Chase. */
  pickup: (k, { alt = false } = {}) => {
    const [from, to] = alt ? [k.note(2), k.note(0)] : [k.note(0), k.note(2)]
    k.tone({ freq: from, to, glide: 0.06, type: 'pulse', duty: 0.5, gain: 0.055, decay: 0.07, filter: 2400 })
  },
  spawn: (k) => {
    k.tone({ freq: 110, to: 220, glide: 0.25, type: 'square', filter: 900, gain: 0.05, decay: 0.3 })
    k.noise({ filter: 'lowpass', freq: 500, gain: 0.04, decay: 0.2 })
  },
  chase: (k) => k.tone({ freq: 300, to: 900, glide: 0.35, type: 'sawtooth', filter: 1800, gain: 0.04, attack: 0.02, decay: 0.4 }),
  retreat: (k) => {
    k.tone({ freq: 900, to: 300, glide: 0.3, gain: 0.06, decay: 0.35 })
    k.tone({ freq: 450, to: 150, glide: 0.3, type: 'triangle', gain: 0.03, decay: 0.35 })
  },

  /* Python Snake. */
  eat: (k, { step = 0 } = {}) => {
    const freq = k.note(step % 10)
    k.tone({ freq, to: freq * 1.335, glide: 0.05, type: 'pulse', duty: 0.5, gain: 0.075, decay: 0.08, filter: 3000 })
    k.noise({ filter: 'highpass', freq: 3000, gain: 0.02, decay: 0.01 })
  },
  conflict: (k) => {
    const freq = k.note(0, -1)
    k.tone({ freq, type: 'sawtooth', filter: 1400, gain: 0.045, decay: 0.25 })
    k.tone({ freq: freq * 1.06, type: 'sawtooth', filter: 1400, gain: 0.045, decay: 0.25 })
    k.noise({ filter: 'lowpass', freq: 400, gain: 0.06, decay: 0.08 })
  },
  grow: (k) => fanfare(k, [0, 2, 4, 7], 0.035, { duty: 0.125, gain: 0.04, octave: 1 }),

  /* Malloc Tower. */
  // Blok legne na toranj: tup udarac i ton koji se penje sa nizom poravnatih.
  place: (k, { step = 0 } = {}) => {
    k.tone({ freq: 160, to: 70, glide: 0.08, type: 'triangle', gain: 0.15, decay: 0.12 })
    k.noise({ filter: 'lowpass', freq: 1600, gain: 0.05, decay: 0.045 })
    if (step > 0) k.tone({ freq: k.note(step % 10, -1), type: 'square', filter: 2200, gain: 0.025, decay: 0.08 })
  },
  // Odsečen višak bloka: rez, pa disonantan "buzz" greške.
  slice: (k, { big = false } = {}) => {
    k.noise({ filter: 'highpass', freq: 4000, to: 900, glide: 0.12, gain: big ? 0.09 : 0.065, decay: 0.14 })
    k.tone({ freq: 233, type: 'square', gain: 0.03, decay: big ? 0.16 : 0.09, filter: 1600 }, 0.03)
    k.tone({ freq: 247, type: 'square', gain: 0.03, decay: big ? 0.16 : 0.09, filter: 1600 }, 0.03)
  },
  realloc: (k) => fanfare(k, [0, 2, 4, 5], 0.04, { octave: 1, gain: 0.035, duty: 0.125 }),
  // Page fault: dva klika "diska" i spor uzlazni ton dok se stranica mapira.
  pagefault: (k) => {
    k.noise({ freq: 3200, q: 4, gain: 0.05, decay: 0.03 })
    k.noise({ freq: 2500, q: 4, gain: 0.05, decay: 0.03 }, 0.08)
    k.tone({ freq: k.note(0, -1), to: k.note(4, -1), glide: 0.3, type: 'triangle', gain: 0.06, decay: 0.35 }, 0.12)
    k.tone({ freq: k.note(5), type: 'triangle', gain: 0.05, decay: 0.2, space: 0.3 }, 0.45)
  },
  swapout: (k) => {
    k.tone({ freq: 700, to: 260, glide: 0.25, type: 'triangle', gain: 0.05, decay: 0.3 })
    k.noise({ filter: 'lowpass', freq: 900, gain: 0.03, decay: 0.2 })
  },
  swapin: (k) => {
    k.tone({ freq: 260, to: 900, glide: 0.18, type: 'triangle', gain: 0.045, decay: 0.25 })
  },
  // SIGSEGV: pad, pa "digitalni" raspad nadole.
  segfault: (k) => {
    SOUNDS.crash(k)
    for (let i = 0; i < 6; i++) {
      k.tone({ freq: 880 / (1 + i * 0.45), type: 'square', gain: 0.03, decay: 0.05, filter: 3000 }, 0.12 + i * 0.06)
    }
  },

  /* Inheritance Run. */
  // Promena trake: kratak "swish" gume, malo viši ka desnoj traci.
  lane: (k, { dir = 0 } = {}) => {
    k.noise({ filter: 'bandpass', freq: 1400 + dir * 300, to: 2600 + dir * 300, glide: 0.08, q: 1.5, gain: 0.05, decay: 0.1 })
    k.tone({ freq: 220 + dir * 30, to: 300 + dir * 30, glide: 0.06, type: 'triangle', gain: 0.03, decay: 0.07 })
  },
  // Prolazak kroz kapiju: električni "zap" polja i uzlazni akord.
  gate: (k) => {
    k.noise({ filter: 'highpass', freq: 2500, to: 6000, glide: 0.15, gain: 0.05, decay: 0.18 })
    k.tone({ freq: 120, to: 60, glide: 0.1, type: 'triangle', gain: 0.12, decay: 0.12 })
    fanfare(k, [0, 2, 4, 5], 0.035, { duty: 0.25, gain: 0.04, octave: 1 })
  },
  // Vozilo postaje izvedena klasa: "kompajliranje" (brzi tikovi), pa udarac i akord koji raste sa nivoom klase.
  evolve: (k, { tier = 1 } = {}) => {
    for (let i = 0; i < 5; i++) k.noise({ filter: 'highpass', freq: 5000, gain: 0.025, decay: 0.012 }, i * 0.03)
    k.tone({ freq: 140, to: 55, glide: 0.18, type: 'triangle', gain: 0.18, decay: 0.22 }, 0.15)
    k.noise({ filter: 'lowpass', freq: 2400, to: 300, glide: 0.25, gain: 0.08, decay: 0.3 }, 0.15)
    chord(k, [tier, tier + 2, tier + 4], 0.16, { gain: 0.045, decay: 0.8 })
  },
  // Poziv metode: kratak "blip" po svakom okviru poziva (override -> base -> Vehicle silazi niz lestvicu).
  call: (k, { frames = 1, base = false } = {}) => {
    k.noise({ filter: 'highpass', freq: 3000, gain: 0.03, decay: 0.05 })
    for (let i = 0; i < Math.min(frames, 4); i++) {
      k.tone({ freq: k.note((base ? 5 : 7) - i * 2, 0), type: 'pulse', duty: 0.25, gain: 0.05, decay: 0.09, filter: 3600 }, 0.02 + i * 0.07)
    }
  },
  // Račvanje ka završnoj fazi: dva tona koja se razilaze, pa akord.
  fork: (k) => {
    k.tone({ freq: k.note(0), to: k.note(3), glide: 0.2, type: 'pulse', duty: 0.25, gain: 0.04, decay: 0.25, filter: 3000 })
    k.tone({ freq: k.note(0), to: k.note(0, -1), glide: 0.2, type: 'pulse', duty: 0.25, gain: 0.04, decay: 0.25, filter: 3000 })
    chord(k, [0, 2, 4], 0.2, { gain: 0.04, decay: 0.6 })
  },
  // Odlazak sa rampe: motor zaurla naviše i udar vazduha.
  takeoff: (k) => {
    k.tone({ freq: 90, to: 420, glide: 0.5, type: 'sawtooth', gain: 0.07, decay: 0.6, filter: 1800 })
    k.noise({ filter: 'bandpass', freq: 600, to: 3200, glide: 0.5, q: 1.2, gain: 0.08, decay: 0.6 })
    k.tone({ freq: 70, to: 40, glide: 0.2, gain: 0.2, decay: 0.25 })
  },
  // Boost u vazduhu: kratak plamen (šum) i ton koji skače.
  boost: (k, { left = 0 } = {}) => {
    k.noise({ filter: 'lowpass', freq: 900, to: 3000, glide: 0.12, gain: 0.1, decay: 0.25 })
    k.tone({ freq: k.note(7 - left), to: k.note(9 - left), glide: 0.08, type: 'square', gain: 0.035, decay: 0.15, filter: 2600 })
  },
  // Oznaka daljine u letu: tihi "ping".
  marker: (k, { step = 0 } = {}) => k.tone({ freq: k.note(step, 1), type: 'triangle', gain: 0.025, decay: 0.12 }),
  // Sletanje: tup udarac i prašina.
  land: (k) => {
    k.tone({ freq: 120, to: 35, glide: 0.25, gain: 0.26, decay: 0.35 })
    k.noise({ filter: 'lowpass', freq: 1800, to: 200, glide: 0.4, gain: 0.12, decay: 0.5 })
  },
  // Probijena kocka: tresak drveta i stakla, tup udarac (jači izuzetak = dublji), ton se penje sa nizom.
  smash: (k, { step = 0, damage = 2 } = {}) => {
    k.noise({ filter: 'bandpass', freq: 2600, to: 500, glide: 0.18, q: 0.9, gain: 0.11, decay: 0.2 })
    k.noise({ filter: 'highpass', freq: 4500, gain: 0.04, decay: 0.09 }, 0.03)
    k.tone({ freq: 150 - damage * 12, to: 40, glide: 0.2, gain: 0.22, decay: 0.26 })
    k.tone({ freq: k.note(step, 1), type: 'pulse', duty: 0.25, gain: 0.03, decay: 0.1, filter: 3200 }, 0.05)
  },
}

// Najkraći razmak između dva ista zvuka (s): brza paljba ne sme da se pretvori u šum.
const GAPS = { reelStop: 0.05, hover: 0.05, tick: 0.02, type: 0.012, shoot: 0.04, error: 0.04, flip: 0.02, crumble: 0.03, pickup: 0.03, explode: 0.03, lane: 0.04, smash: 0.03, marker: 0.05 }
const lastPlayed = {}

function kit(a) {
  const t = a.ctx.currentTime + 0.005
  const { root, scale } = music.key()
  const pentatonic = PENTATONIC[scale] ?? PENTATONIC.minor
  return {
    tone: (params, at = 0) => tone(a, a.sfxBus, t + at, params),
    noise: (params, at = 0) => noise(a, a.sfxBus, t + at, params),
    /** Stupanj pentatonike u tonalitetu muzike (0 = tonika, 5 = oktava više). */
    note: (step, octave = 0) => {
      const index = ((step % 5) + 5) % 5
      return mtof(root + 12 + 12 * (Math.floor(step / 5) + octave) + pentatonic[index])
    },
  }
}

export const sfx = {
  /** Pušta efekat po imenu; options zavise od zvuka (npr. { step } za penjanje po lestvici). */
  play(name, options) {
    const sound = SOUNDS[name]
    if (!sound || !getAudioSettings().sfx) return
    const a = audio()
    if (!a) return
    const now = a.ctx.currentTime
    if (GAPS[name] && now - (lastPlayed[name] ?? -1) < GAPS[name]) return
    lastPlayed[name] = now
    try {
      sound(kit(a), options)
    } catch (error) {
      // Zvuk nikad ne sme da sruši igru; u dev modu se bar vidi šta je pošlo naopako.
      if (import.meta.env.DEV) console.warn(`sfx "${name}":`, error)
    }
  },
}
