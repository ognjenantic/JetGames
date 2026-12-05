import { pulseWave } from './engine.js'

/*
 * Osnovni gradivni blokovi zvuka: ton (oscilator + anvelopa + filter) i šum.
 * Zajednički su za muziku i efekte. `a` je graf iz engine.js, `out` čvor u koji ton ide.
 */

export const mtof = (midi) => 440 * 2 ** ((midi - 69) / 12)

const MIN = 0.0001

/** Gain anvelopa: brz napad, opadanje ka sustain-u, otpuštanje. Vraća trenutak kada je ton gotov. */
function envelope(param, t, { gain, attack, decay, sustain, hold, release }) {
  param.setValueAtTime(MIN, t)
  param.linearRampToValueAtTime(gain, t + attack)
  if (sustain > 0) {
    param.setTargetAtTime(gain * sustain, t + attack, decay / 3)
    const off = t + Math.max(attack, hold)
    param.setTargetAtTime(MIN, off, release / 3)
    return off + release * 1.4
  }
  param.setTargetAtTime(MIN, t + attack, decay / 3)
  return t + attack + decay * 1.4
}

/** Izlaz sa panoramom i slanjem u reverb (`space`) i delay (`echo`). */
function route(a, node, out, t, { pan = 0, space = 0, echo = 0, end }) {
  let tail = node
  if (pan && a.ctx.createStereoPanner) {
    const panner = a.ctx.createStereoPanner()
    panner.pan.setValueAtTime(pan, t)
    tail = tail.connect(panner)
  }
  tail.connect(out)
  const sends = []
  if (space > 0) sends.push([out === a.sfxBus ? a.room : a.reverb, space])
  if (echo > 0) sends.push([a.delay, echo])
  for (const [target, amount] of sends) {
    const send = a.ctx.createGain()
    send.gain.value = amount
    tail.connect(send).connect(target)
  }
  // Čvorovi se sami oslobađaju kada se izvor zaustavi; ovde samo za svaki slučaj posle kraja.
  return end
}

/**
 * Jedan ton. Glavni parametri:
 * freq, type ('sine' | 'triangle' | 'square' | 'sawtooth' | 'pulse'), duty (za pulse),
 * gain, attack, decay, sustain (0..1), hold (koliko traje do otpuštanja), release,
 * to + glide (klizanje frekvencije), detune (centi), filter + filterTo + filterTime + q (lowpass),
 * vibrato ({ rate, depth } u centima), pan, space, echo.
 */
export function tone(a, out, t, options) {
  const {
    freq,
    type = 'sine',
    duty = 0.25,
    gain = 0.1,
    attack = 0.004,
    decay = 0.15,
    sustain = 0,
    hold = 0,
    release = 0.08,
    to,
    glide = 0.1,
    detune = 0,
    filter,
    filterTo,
    filterTime,
    q = 0.7,
    vibrato,
  } = options
  const { ctx } = a
  const osc = ctx.createOscillator()
  if (type === 'pulse') osc.setPeriodicWave(pulseWave(a, duty))
  else osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + glide)
  if (detune) osc.detune.setValueAtTime(detune, t)

  if (vibrato) {
    const lfo = ctx.createOscillator()
    const depth = ctx.createGain()
    lfo.frequency.value = vibrato.rate
    depth.gain.value = vibrato.depth
    lfo.connect(depth).connect(osc.detune)
    lfo.start(t)
    lfo.stop(t + (sustain > 0 ? hold + release * 2 : decay * 2) + 0.2)
  }

  let node = osc
  if (filter) {
    const lowpass = ctx.createBiquadFilter()
    lowpass.type = 'lowpass'
    lowpass.Q.value = q
    lowpass.frequency.setValueAtTime(filter, t)
    if (filterTo) lowpass.frequency.exponentialRampToValueAtTime(filterTo, t + (filterTime ?? decay))
    node = node.connect(lowpass)
  }
  const amp = ctx.createGain()
  const end = envelope(amp.gain, t, { gain, attack, decay, sustain, hold, release })
  node.connect(amp)
  osc.start(t)
  osc.stop(end + 0.05)
  return route(a, amp, out, t, { ...options, end })
}

/**
 * Šum kroz filter: udaraljke, "whoosh", eksplozije.
 * filter: 'lowpass' | 'highpass' | 'bandpass', freq, to (klizanje filtera), q, gain, attack, decay.
 */
export function noise(a, out, t, options) {
  const {
    filter = 'bandpass',
    freq = 2000,
    to,
    glide,
    q = 1,
    gain = 0.1,
    attack = 0.002,
    decay = 0.1,
    sustain = 0,
    hold = 0,
    release = 0.05,
  } = options
  const { ctx } = a
  const source = ctx.createBufferSource()
  source.buffer = a.noise
  const shape = ctx.createBiquadFilter()
  shape.type = filter
  shape.Q.value = q
  shape.frequency.setValueAtTime(freq, t)
  if (to) shape.frequency.exponentialRampToValueAtTime(to, t + (glide ?? decay))
  const amp = ctx.createGain()
  const end = envelope(amp.gain, t, { gain, attack, decay, sustain, hold, release })
  source.connect(shape).connect(amp)
  source.start(t, Math.random() * 1.5)
  source.stop(end + 0.05)
  return route(a, amp, out, t, { ...options, end })
}
