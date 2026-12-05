/*
 * Zajednički Web Audio graf za muziku i zvučne efekte (sve se sintetiše, bez audio fajlova).
 *
 *   muzika:  traka -> musicBus -> musicFilter (prigušenje u pauzi) -> duck -> master
 *            (+ slanje u reverb i delay, koji se vraćaju u musicBus)
 *   efekti:  sfxBus -> master (+ kratak reverb sobe)
 *   master -> kompresor -> zvučnici
 *
 * Browser pušta zvuk tek posle prve interakcije korisnika, pa se graf pravi na prvi
 * klik ili taster; muzika koja je do tada tražena kreće sama (`onUnlock`).
 * Kada se tab sakrije, kontekst se suspenduje (nema "rupa" u muzici od usporenih tajmera).
 */

const STORAGE_KEY = 'jetbrains.audio'
const MUSIC_LEVEL = 0.34 // muzika je ispod efekata: pogodak mora uvek da se čuje
const SFX_LEVEL = 0.85
const FADE = 0.08 // s, za uključivanje i isključivanje

let ctx = null
let graph = null
let settings = loadSettings()
const settingsListeners = new Set()
const unlockListeners = new Set()

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return { music: saved.music !== false, sfx: saved.sfx !== false }
  } catch {
    return { music: true, sfx: true }
  }
}

/** Impuls za reverb: stereo šum koji eksponencijalno opada. */
function impulse(context, seconds, decay) {
  const length = Math.floor(context.sampleRate * seconds)
  const buffer = context.createBuffer(2, length, context.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** decay
  }
  return buffer
}

function noiseBuffer(context) {
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

function build() {
  const Context = window.AudioContext ?? window.webkitAudioContext
  if (!Context) return false
  ctx = new Context({ latencyHint: 'interactive' })

  const compressor = ctx.createDynamicsCompressor()
  compressor.threshold.value = -16
  compressor.knee.value = 10
  compressor.ratio.value = 4
  compressor.attack.value = 0.003
  compressor.release.value = 0.18
  const master = ctx.createGain()
  master.gain.value = 0.9
  master.connect(compressor).connect(ctx.destination)

  // Muzika: prigušenje za pauzu (lowpass + tiše) je posle busa, pa važi i za reverb i delay.
  const duck = ctx.createGain()
  duck.connect(master)
  const musicFilter = ctx.createBiquadFilter()
  musicFilter.type = 'lowpass'
  musicFilter.frequency.value = 20000
  musicFilter.Q.value = 0.8
  musicFilter.connect(duck)
  const musicBus = ctx.createGain()
  musicBus.gain.value = settings.music ? MUSIC_LEVEL : 0
  musicBus.connect(musicFilter)

  const reverb = ctx.createConvolver()
  reverb.buffer = impulse(ctx, 2.6, 2.6)
  const reverbReturn = ctx.createGain()
  reverbReturn.gain.value = 0.5
  reverb.connect(reverbReturn).connect(musicBus)

  // Delay (eho) u ritmu trake; vreme postavlja muzika prema tempu.
  const delay = ctx.createDelay(2)
  delay.delayTime.value = 0.36
  const delayTone = ctx.createBiquadFilter()
  delayTone.type = 'lowpass'
  delayTone.frequency.value = 2400
  const feedback = ctx.createGain()
  feedback.gain.value = 0.34
  const delayReturn = ctx.createGain()
  delayReturn.gain.value = 0.55
  delay.connect(delayTone)
  delayTone.connect(feedback).connect(delay)
  delayTone.connect(delayReturn).connect(musicBus)

  const sfxBus = ctx.createGain()
  sfxBus.gain.value = settings.sfx ? SFX_LEVEL : 0
  sfxBus.connect(master)
  const room = ctx.createConvolver()
  room.buffer = impulse(ctx, 1.1, 3.5)
  const roomReturn = ctx.createGain()
  roomReturn.gain.value = 0.6
  room.connect(roomReturn).connect(sfxBus)

  graph = { ctx, master, musicBus, musicFilter, duck, reverb, delay, sfxBus, room, noise: noiseBuffer(ctx), waves: {} }
  return true
}

let unlocked = false

function unlock() {
  if (!ctx && !build()) return
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume()
  if (unlocked) return
  unlocked = true
  for (const listener of unlockListeners) listener()
}

const GESTURES = ['pointerdown', 'keydown', 'touchend']
for (const type of GESTURES) window.addEventListener(type, unlock, { capture: true })

const onVisibility = () => {
  if (!ctx) return
  if (document.hidden) ctx.suspend()
  else ctx.resume()
}
document.addEventListener('visibilitychange', onVisibility)

// Dev (HMR): stara kopija modula gasi svoj kontekst, da ne bi ostala "duh" muzika uz novu.
import.meta.hot?.dispose(() => {
  for (const type of GESTURES) window.removeEventListener(type, unlock, { capture: true })
  document.removeEventListener('visibilitychange', onVisibility)
  ctx?.close()
})

/** Graf zvuka, ili null dok korisnik još nije ništa kliknuo. */
export function audio() {
  return unlocked ? graph : null
}

export function onUnlock(listener) {
  unlockListeners.add(listener)
  return () => unlockListeners.delete(listener)
}

/** Talas zadate širine impulsa (pulse wave), kao na starim konzolama; keširan po širini. */
export function pulseWave(a, duty) {
  if (!a.waves[duty]) {
    const harmonics = 40
    const real = new Float32Array(harmonics)
    const imag = new Float32Array(harmonics)
    for (let n = 1; n < harmonics; n++) real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty)
    a.waves[duty] = a.ctx.createPeriodicWave(real, imag)
  }
  return a.waves[duty]
}

/* Podešavanja: muzika i efekti se gase odvojeno i pamte u localStorage. */

export function getAudioSettings() {
  return settings
}

export function setAudioSetting(key, value) {
  settings = { ...settings, [key]: value }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Bez localStorage-a podešavanje važi do zatvaranja stranice.
  }
  if (graph) {
    const bus = key === 'music' ? graph.musicBus : graph.sfxBus
    const level = key === 'music' ? MUSIC_LEVEL : SFX_LEVEL
    bus.gain.setTargetAtTime(value ? level : 0, ctx.currentTime, FADE)
  }
  for (const listener of settingsListeners) listener()
}

export function subscribeAudioSettings(listener) {
  settingsListeners.add(listener)
  return () => settingsListeners.delete(listener)
}
