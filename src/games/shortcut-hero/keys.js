/*
 * Parsiranje, prikaz i poređenje prečica.
 *
 * Prečica se zapisuje kao tekst: 'Ctrl+Alt+L', 'Meta+/', 'Shift+F6' ili
 * 'Shift Shift' (dvostruki Shift, Search Everywhere). Poslednji token je taster,
 * ostali su modifikatori. Oznake tastera zavise od keymap-a ('mac' ili 'win').
 */

export const IS_MAC =
  typeof navigator !== 'undefined' &&
  /mac|iphone|ipad/i.test(navigator.userAgentData?.platform ?? navigator.platform ?? '')

export const KEYMAPS = {
  mac: {
    name: 'macOS',
    mods: { ctrl: '⌃', alt: '⌥', shift: '⇧', meta: '⌘' },
    keys: { Enter: '↩', Backspace: '⌫' },
  },
  win: {
    name: 'Windows',
    mods: { ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', meta: 'Win' },
    keys: {},
  },
}

export const DEFAULT_KEYMAP = IS_MAC ? 'mac' : 'win'

const MOD_ORDER = ['ctrl', 'alt', 'shift', 'meta']
const MODIFIER_KEYS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'CapsLock', 'Fn'])

export const DOUBLE_SHIFT = 'double-shift'

const labelsFor = (keymap, mods, key) => {
  const { mods: modLabels, keys: keyLabels } = KEYMAPS[keymap]
  return [...MOD_ORDER.filter((mod) => mods[mod]).map((mod) => modLabels[mod]), keyLabels[key] ?? key]
}

export function parseShortcut(text, keymap) {
  if (text === 'Shift Shift') {
    const shift = KEYMAPS[keymap].mods.shift
    return { double: true, keys: [shift, shift] }
  }

  const tokens = text.split('+')
  const key = tokens.pop()
  const mods = { ctrl: false, alt: false, shift: false, meta: false }
  for (const token of tokens) mods[token.toLowerCase()] = true

  let code = key
  let char = null
  if (/^[A-Z]$/.test(key)) {
    code = `Key${key}`
    char = key.toLowerCase()
  } else if (key === '/') {
    code = 'Slash'
    char = '/'
  }

  return { double: false, mods, code, char, keys: labelsFor(keymap, mods, key) }
}

/*
 * input je ili DOUBLE_SHIFT ili { ctrl, alt, shift, meta, code, key } iz KeyboardEvent-a.
 * Slova se porede i po fizičkoj poziciji (code) i po znaku (key), da bi radilo
 * i na rasporedima gde su Y i Z zamenjeni (srpski, nemački).
 */
export function matches(spec, input) {
  if (spec.double) return input === DOUBLE_SHIFT
  if (input === DOUBLE_SHIFT) return false
  const { mods } = spec
  if (
    input.ctrl !== mods.ctrl ||
    input.alt !== mods.alt ||
    input.shift !== mods.shift ||
    input.meta !== mods.meta
  ) {
    return false
  }
  return input.code === spec.code || (spec.char !== null && input.key.toLowerCase() === spec.char)
}

export const isModifierKey = (key) => MODIFIER_KEYS.has(key)

export function inputFromEvent(event) {
  return {
    ctrl: event.ctrlKey,
    alt: event.altKey,
    shift: event.shiftKey,
    meta: event.metaKey,
    code: event.code,
    key: event.key,
  }
}

/** Oznake tastera za prikaz onoga što je igrač upravo pritisnuo. */
export function labelInput(input, keymap) {
  if (input === DOUBLE_SHIFT) {
    const shift = KEYMAPS[keymap].mods.shift
    return [shift, shift]
  }
  let key = input.key
  if (input.code.startsWith('Key')) key = input.code.slice(3)
  else if (input.code.startsWith('Digit')) key = input.code.slice(5)
  else if (input.code === 'Slash') key = '/'
  else if (key === ' ') key = 'Space'
  else if (key.length === 1) key = key.toUpperCase()
  return labelsFor(keymap, input, key)
}
