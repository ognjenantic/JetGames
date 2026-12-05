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
    rules:
      'Pritisni tačnu prečicu kada taster stigne do svetleće linije (tada zasvetli zeleno). Malo ranije se prašta, a pogrešna prečica prekida combo.',
    controls: [{ keys: ['Ctrl', 'Alt', 'Shift', '…'], label: 'Prečice sa tastera na stazi' }],
    Component: lazy(() => import('./shortcut-hero/index.jsx')),
  },
  'garbage-collector': {
    id: 'garbage-collector',
    title: 'Garbage Collector',
    rules:
      'Space Invaders na heap-u: očisti formaciju objekata pre nego što stigne do crvene linije (OutOfMemoryError). Izbegavaj izuzetke koji padaju, a obori System.gc() tanjir za dupli hitac.',
    controls: [
      { keys: ['←', '→'], label: 'Pomeranje kolektora' },
      { keys: ['Space'], label: 'Pucanje (drži za rafal)' },
    ],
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
  'query-racer': {
    id: 'query-racer',
    title: 'Query Racer',
    rules: 'Kucaj SQL upite znak po znak, tačno kako piše. Novi red je Enter (uvlačenje dodaje editor), a gotov upit izvrši sa Ctrl+Enter. Greška ne pomera kursor i prekida combo.',
    controls: [
      { keys: ['A', '…', 'Z'], label: 'Kucanje upita' },
      { keys: ['Enter'], label: 'Novi red' },
      { keys: ['Ctrl', 'Enter'], label: 'Izvrši upit (⌘+Enter na macOS-u)' },
    ],
    Component: lazy(() => import('./query-racer/index.jsx')),
  },
}

export const GAME_IDS = Object.keys(GAMES)

export const getGame = (id) => GAMES[id] ?? null
