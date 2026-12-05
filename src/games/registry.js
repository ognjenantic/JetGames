import { lazy } from 'react'

/*
 * Registar mini igara. Svaka igra živi u svom folderu i učitava se lenjo.
 *
 * UGOVOR: default export foldera igre je React komponenta
 *
 *   function Game({ session, product })
 *
 * - `session` je zustand store iz game-shell/createGameSession.js. Igra iz njega
 *   čita stanje (useStore(session, selector) ili session.getState() u petlji)
 *   i javlja događaje: addScore(), setCombo(), end().
 * - Igra NE crta tajmer, skor ni iskakuće oznake, to radi <GameShell>.
 * - Igra sme da radi samo dok je status === 'running'.
 * - `controls` su nizovi tastera za ikonice na banneru.
 */
export const GAMES = {
  'shortcut-hero': {
    id: 'shortcut-hero',
    title: 'Shortcut Hero',
    rules: 'Pritisni tačnu prečicu u trenutku kada kartica pređe preko zone pogotka.',
    controls: [{ keys: ['Ctrl', 'Alt', 'Shift', '…'], label: 'Prečice sa kartica' }],
    Component: lazy(() => import('./shortcut-hero/index.jsx')),
  },
  'garbage-collector': {
    id: 'garbage-collector',
    title: 'Garbage Collector',
    rules: 'Hvataj sive (unused) promenljive, a izbegavaj one koje se još koriste.',
    controls: [{ keys: ['←', '→'], label: 'Pomeranje kolektora' }],
    Component: lazy(() => import('./garbage-collector/index.jsx')),
  },
  'python-snake': {
    id: 'python-snake',
    title: 'Python Snake',
    rules: 'Jedi pakete i puni requirements.txt, ali izbegavaj crvene konflikte verzija. Ne udaraj u zid ni u svoj rep.',
    controls: [
      { keys: ['←', '↑', '↓', '→'], label: 'Kretanje zmije' },
      { keys: ['W', 'A', 'S', 'D'], label: 'Ili WASD' },
    ],
    Component: lazy(() => import('./python-snake/index.jsx')),
  },
  'web-stack-memory': {
    id: 'web-stack-memory',
    title: 'Web Stack Memory',
    rules: 'Spoji svaku web tehnologiju sa isečkom koda iz njenog fajla. Na početku runde kartice se kratko otvore, zapamti ih.',
    controls: [
      { keys: ['Klik'], label: 'Otvori karticu' },
      { keys: ['Alt', 'F7'], label: 'Find Usages' },
    ],
    Component: lazy(() => import('./web-stack-memory/index.jsx')),
  },
  'agent-chase': {
    id: 'agent-chase',
    title: 'Agent Chase',
    rules: 'Skupi sve zadatke u lavirintu i ne daj agentima da te uhvate.',
    controls: [{ keys: ['←', '↑', '↓', '→'], label: 'Kretanje kursora' }],
    Component: lazy(() => import('./agent-chase/index.jsx')),
  },
}

export const GAME_IDS = Object.keys(GAMES)

export const getGame = (id) => GAMES[id] ?? null
