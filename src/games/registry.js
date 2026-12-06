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
 *   Za veliki napredak igra nagrađuje vremenom: addTime(s) dodaje sekunde (najviše do punih 60),
 *   resetTime() vraća tajmer na puno; obe vraćaju stvarno dobijene sekunde (0 ako je sat pun).
 *   Odigrano vreme je `elapsed` (ne `duration - timeLeft`).
 * - Igra NE crta tajmer, skor ni iskakuće oznake, to radi <GameShell>.
 * - Igra sme da radi samo dok je status === 'running'.
 * - `controls` su nizovi tastera za ikonice na banneru; `touch` su isto to za telefon (banner bira po uređaju).
 * - `scoring` je profil skora koji crta <GameShell>: natpis combo-a (`comboLabel`),
 *   broj koraka do sledećeg množioca (`steps`, tačkice; više od 10 = traka),
 *   format skora (`format`: 'plain' ili 'padded' na 6 cifara), stil oznaka (`popup`) i ivica
 *   table za najave i oznake bez mesta (`dock`: 'top' (podrazumevano) ili 'bottom'; igra je
 *   može menjati usput kroz setDockEdge, npr. dalje od igrača; `dockInset` su klase koje
 *   sužavaju dok, npr. pored bočnog panela).
 *   Igra javlja metar kroz setCombo(combo, { multiplier, progress, timer }),
 *   mesto oznake kroz addScore(points, label, { at }) i najave kroz announce().
 * - `Summary({ summary })` je prikaz rezultata igre na ekranu sa rezultatom
 *   (statistika + „Šta si naučio“); summary može biti null ako partija nije imala događaja.
 */
export const GAMES = {
  'malloc-tower': {
    id: 'malloc-tower',
    rules:
      'Slaži memorijske blokove na heap. Spusti blok tačno iznad prethodnog: višak koji visi se odseca kao greška alokacije (overflow, fragmentacija), a blok koji promaši toranj je Segmentation fault.',
    controls: [
      { keys: ['Space'], label: 'Spusti blok (ili klik na tablu)' },
      { keys: ['Enter'], label: 'Takođe spušta blok' },
    ],
    touch: [{ keys: ['Tap'], label: 'Dodir bilo gde na tabli spušta blok' }],
    scoring: { comboLabel: 'Aligned', steps: 3, popup: 'alloc' },
    Component: lazy(() => import('./malloc-tower/index.jsx')),
    Summary: lazy(() => import('./malloc-tower/Summary.jsx')),
  },
  'garbage-collector': {
    id: 'garbage-collector',
    rules:
      'Space Invaders na heap-u: očisti formaciju objekata pre nego što stigne do crvene linije (OutOfMemoryError). Izbegavaj izuzetke koji padaju, a obori System.gc() tanjir za dupli hitac.',
    controls: [
      { keys: ['←', '→'], label: 'Pomeranje kolektora' },
      { keys: ['Space'], label: 'Pucanje (drži za rafal)' },
    ],
    touch: [{ keys: ['Drži', 'Prevuci'], label: 'Prst na tabli puca, kolektor ide za prstom' }],
    scoring: { comboLabel: 'Chain', steps: 5, format: 'padded', scoreLabel: 'Score<1>', popup: 'pixel' },
    Component: lazy(() => import('./garbage-collector/index.jsx')),
    Summary: lazy(() => import('./garbage-collector/Summary.jsx')),
  },
  'python-snake': {
    id: 'python-snake',
    rules: 'Jedi pakete i puni requirements.txt, ali izbegavaj crvene konflikte verzija. Ne udaraj u zid ni u svoj rep.',
    controls: [
      { keys: ['←', '↑', '↓', '→'], label: 'Kretanje zmije' },
      { keys: ['W', 'A', 'S', 'D'], label: 'Ili WASD' },
    ],
    touch: [{ keys: ['Swipe'], label: 'Prevuci prstom u pravcu skretanja' }],
    // Dok ne ide preko panela requirements.txt (od md).
    scoring: { comboLabel: 'pip install', steps: 5, popup: 'pkg', dockInset: 'md:right-52 lg:right-64' },
    Component: lazy(() => import('./python-snake/index.jsx')),
    Summary: lazy(() => import('./python-snake/Summary.jsx')),
  },
  'web-stack-memory': {
    id: 'web-stack-memory',
    rules: 'Spoji svaku web tehnologiju sa isečkom koda iz njenog fajla. Na početku runde kartice se kratko otvore, zapamti ih.',
    controls: [
      { keys: ['Klik'], label: 'Otvori karticu' },
      { keys: ['Alt', 'F7'], label: 'Find Usages' },
    ],
    touch: [
      { keys: ['Tap'], label: 'Otvori karticu' },
      { keys: ['Usages'], label: 'Find Usages (dugme dole desno)' },
    ],
    scoring: { comboLabel: 'Parovi', steps: 3, popup: 'card' },
    Component: lazy(() => import('./web-stack-memory/index.jsx')),
    Summary: lazy(() => import('./web-stack-memory/Summary.jsx')),
  },
  'agent-chase': {
    id: 'agent-chase',
    rules: 'Skupi sve zadatke u lavirintu i ne daj agentima da te uhvate. Veliki token u uglu je 429 Rate limit: agenti nekoliko sekundi beže i tada ih ti možeš uhvatiti.',
    controls: [{ keys: ['←', '↑', '↓', '→'], label: 'Kretanje kursora' }],
    touch: [{ keys: ['Swipe'], label: 'Prevuci prstom u pravcu kretanja' }],
    scoring: { comboLabel: 'Chain', popup: 'chain' },
    Component: lazy(() => import('./agent-chase/index.jsx')),
    Summary: lazy(() => import('./agent-chase/Summary.jsx')),
  },
  'query-racer': {
    id: 'query-racer',
    rules: 'Kucaj SQL upite znak po znak, kako piše (velika i mala slova nisu bitna). Novi red je Enter (uvlačenje dodaje editor), a gotov upit izvrši sa Ctrl+Enter. Greška ne pomera kursor i prekida combo.',
    controls: [
      { keys: ['A', '…', 'Z'], label: 'Kucanje upita' },
      { keys: ['Enter'], label: 'Novi red' },
      { keys: ['Ctrl', 'Enter'], label: 'Izvrši upit (⌘+Enter na macOS-u)' },
    ],
    touch: [
      { keys: ['Tap'], label: 'Dodir na editor otvara tastaturu' },
      { keys: ['↵'], label: 'Novi red' },
      { keys: ['▶ Run'], label: 'Izvrši upit' },
    ],
    // Upit se kuca od vrha editora, pa najave idu dole (preko Output panela).
    scoring: { comboLabel: 'Flow', steps: 40, popup: 'terminal', dock: 'bottom' },
    Component: lazy(() => import('./query-racer/index.jsx')),
    Summary: lazy(() => import('./query-racer/Summary.jsx')),
  },
  'inheritance-run': {
    id: 'inheritance-run',
    rules:
      'Vozilo samo juri napred kroz redove kapija. Skreni u kapiju koju želiš: svaka je odluka u C# kodu koja gradi klasu tvog vozila. Na kraju biraš završnicu: Launch() sa rampe ili Obstacles(), probijanje kroz zidove izuzetaka.',
    controls: [
      { keys: ['←', '→'], label: 'Promena trake (ili A / D)' },
      { keys: ['Space'], label: 'Boost u letu (ili ↑ / W)' },
      { keys: ['Klik'], label: 'Tap ili swipe levo / desno' },
    ],
    touch: [
      { keys: ['Swipe'], label: 'Prevuci ili dodirni levo / desno za traku' },
      { keys: ['Tap'], label: 'Boost u letu' },
    ],
    // Dok najava ne ide preko panela sa kodom (CodePanel, od lg).
    scoring: { comboLabel: 'Build', steps: 3, popup: 'terminal', dockInset: 'lg:right-[300px] xl:right-[340px]' },
    Component: lazy(() => import('./inheritance-run/index.jsx')),
    Summary: lazy(() => import('./inheritance-run/Summary.jsx')),
  },
}

export const GAME_IDS = Object.keys(GAMES)

export const getGame = (id) => GAMES[id] ?? null
