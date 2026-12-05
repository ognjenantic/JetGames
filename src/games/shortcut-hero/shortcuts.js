import { parseShortcut } from './keys.js'

/*
 * Prečice iz podrazumevanih CLion keymap-ova (Windows/Linux i macOS).
 *
 * `null` znači da prečica na toj platformi ne može da se presretne u browseru
 * (npr. ⌥⌘M minimizuje sve prozore, ⌘L fokusira adresnu traku), pa se preskače.
 * Nikad ne dodavati Ctrl/⌘ + W, T, N, Tab, ⌘Q, ⌘H, ⌘M ni Ctrl+Shift+N/T/W/Q/I/J/A.
 */
const ALL = [
  { id: 'reformat', action: 'Reformat Code', win: 'Ctrl+Alt+L', mac: 'Alt+Meta+L' },
  { id: 'declaration', action: 'Go to Declaration', win: 'Ctrl+B', mac: 'Meta+B' },
  { id: 'rename', action: 'Rename', win: 'Shift+F6', mac: 'Shift+F6' },
  { id: 'extract-variable', action: 'Extract Variable', win: 'Ctrl+Alt+V', mac: 'Alt+Meta+V' },
  { id: 'extract-method', action: 'Extract Function', win: 'Ctrl+Alt+M', mac: null },
  { id: 'context-actions', action: 'Show Context Actions', win: 'Alt+Enter', mac: 'Alt+Enter' },
  { id: 'comment', action: 'Comment Line', win: 'Ctrl+/', mac: 'Meta+/' },
  { id: 'duplicate', action: 'Duplicate Line', win: 'Ctrl+D', mac: 'Meta+D' },
  { id: 'delete-line', action: 'Delete Line', win: 'Ctrl+Y', mac: 'Meta+Backspace' },
  { id: 'run', action: 'Run', win: 'Shift+F10', mac: 'Ctrl+R' },
  { id: 'debug', action: 'Debug', win: 'Shift+F9', mac: 'Ctrl+D' },
  { id: 'build', action: 'Build Project', win: 'Ctrl+F9', mac: 'Meta+F9' },
  { id: 'quick-doc', action: 'Quick Documentation', win: 'Ctrl+Q', mac: 'F1' },
  { id: 'go-to-line', action: 'Go to Line', win: 'Ctrl+G', mac: null },
  { id: 'parameter-info', action: 'Parameter Info', win: 'Ctrl+P', mac: 'Meta+P' },
  { id: 'optimize-imports', action: 'Optimize Imports', win: 'Ctrl+Alt+O', mac: 'Ctrl+Alt+O' },
  { id: 'find-usages', action: 'Find Usages', win: 'Alt+F7', mac: 'Alt+F7' },
  { id: 'file-structure', action: 'File Structure', win: 'Ctrl+F12', mac: 'Meta+F12' },
  {
    id: 'complete-statement',
    action: 'Complete Current Statement',
    win: 'Ctrl+Shift+Enter',
    mac: 'Shift+Meta+Enter',
  },
  { id: 'search-everywhere', action: 'Search Everywhere', win: 'Shift Shift', mac: 'Shift Shift' },
]

const build = (keymap) =>
  ALL.flatMap(({ id, action, win, mac }) => {
    const text = keymap === 'mac' ? mac : win
    if (!text) return []
    const spec = parseShortcut(text, keymap)
    return [{ id, action, spec, keys: spec.keys }]
  })

export const SHORTCUTS = { mac: build('mac'), win: build('win') }
