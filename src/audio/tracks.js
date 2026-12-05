/*
 * Muzičke trake: po jedna za meni (lobby) i za svaku igru (ključ je `gameId`).
 * Sve se sintetiše u music.js, pa je traka samo zapis: tempo, tonalitet, akordi i slojevi.
 *
 * - `root` je MIDI nota tonike, `scale` lestvica, `chords` stupanj lestvice (0 = tonika) po taktu.
 *   `seventh`: akordi imaju i septimu (četiri tona umesto tri).
 * - `echo` je vreme eha u dobama (0.75 = punktirana osmina), `swing` pomera svaku drugu šesnaestinu.
 * - Sloj: `inst` (instrument iz music.js), `pattern` (16 znakova = jedan takt; niz = više taktova),
 *   `min`/`max` (sloj svira samo na tim intenzitetima), `urgent` (samo poslednjih 10 s), `vol`, `octave`.
 *   - bubnjevi (bez `mode`): `x` udarac, `o` tih udarac, `X` naglašen, `.` pauza.
 *   - `mode: 'chord'`: cifra je ton trenutnog akorda (0 prima, 1 terca, 2 kvinta, 3 sledeća oktava...).
 *   - `mode: 'scale'`: cifra je stupanj lestvice (0-9, pa a = 10...), za melodije.
 *   - `mode: 'stack'`: ceo akord odjednom (pad, akordi klavira).
 *   - `-` produžava prethodnu notu.
 *
 * Intenzitet: 0 = mirno (banner, odbrojavanje, rezultat), 1 = igra, 2 = combo množilac je aktivan
 * (dodaje melodiju), a za meni 1 = čekanje i 2 = bubanj se vrti (ulaze bubnjevi).
 * Poslednjih 10 s igre su `urgent`: tempo malo raste i ulaze brze činele.
 */

export const TRACKS = {
  // Meni: mirni synthwave u a-molu (Am F C G); kad se bubanj zavrti, ulaze bubnjevi.
  lobby: {
    bpm: 100,
    root: 57,
    scale: 'minor',
    chords: [0, 5, 2, 6],
    echo: 0.75,
    layers: [
      { inst: 'pad', mode: 'stack', pattern: '0---------------', vol: 0.9 },
      { inst: 'pluck', mode: 'chord', pattern: '0.1.2.3.4.3.2.1.', octave: 1, vol: 0.8 },
      { inst: 'sub', mode: 'chord', pattern: '0-----0-0-----3-', octave: -2, min: 1 },
      { inst: 'shaker', pattern: '..o...o...o...o.', min: 1, max: 1 },
      { inst: 'kick', pattern: 'x...x...x...x...', min: 2 },
      { inst: 'clap', pattern: '....x.......x...', min: 2 },
      { inst: 'hat', pattern: 'o.x.o.x.o.x.o.xo', min: 2 },
    ],
  },

  // CLion / Malloc Tower: synthwave četiri na pod sa oktavnim basom (Em C D Bm).
  'malloc-tower': {
    bpm: 122,
    root: 52,
    scale: 'minor',
    chords: [0, 5, 6, 4],
    echo: 0.75,
    layers: [
      { inst: 'pad', mode: 'stack', pattern: '0---------------' },
      { inst: 'pluck', mode: 'chord', pattern: '0213021302130213', octave: 1, vol: 0.8 },
      { inst: 'bass', mode: 'chord', pattern: '0.3.0.3.0.3.0.3.', octave: -1, min: 1 },
      { inst: 'kick', pattern: 'x...x...x...x...', min: 1 },
      { inst: 'clap', pattern: '....x.......x...', min: 1 },
      { inst: 'openhat', pattern: '..x...x...x...x.', min: 1 },
      {
        inst: 'lead',
        mode: 'scale',
        octave: 1,
        min: 2,
        pattern: ['4---7---6-4-2---', '2---4---5-4-2-0-', '1---3---5-6-5-3-', '4---6---4-3-1---'],
      },
      { inst: 'hat', pattern: 'oxoooxoooxoooxoo', urgent: true },
    ],
  },

  // PyCharm / Python Snake: razigrani chiptune u G-duru (G Em C D).
  'python-snake': {
    bpm: 134,
    root: 55,
    scale: 'major',
    chords: [0, 5, 3, 4],
    echo: 0.5,
    layers: [
      { inst: 'chip', mode: 'chord', pattern: '0.1.2.1.0.1.2.1.', octave: 1, vol: 1.3 },
      { inst: 'pad', mode: 'stack', pattern: '0---------------', vol: 0.8, max: 0 },
      { inst: 'chipbass', mode: 'chord', pattern: '0..3..0.0..3..2.', octave: -1, min: 1 },
      { inst: 'kick', pattern: 'x.......x.x.....', min: 1, vol: 0.8 },
      { inst: 'chipsnare', pattern: '....x.......x...', min: 1 },
      { inst: 'hat', pattern: 'o.o.o.o.o.o.o.o.', min: 1 },
      {
        inst: 'chiplead',
        mode: 'scale',
        octave: 1,
        min: 2,
        pattern: ['4.4.2.0.2---4---', '5.5.4.2.4---7---', '3.3.2.0.2-3-4---', '6---5-4-3-2-1---'],
      },
      { inst: 'hat', pattern: '.o.o.o.o.o.o.o.o', urgent: true },
    ],
  },

  // IntelliJ IDEA / Garbage Collector: tamni svemir u c-molu (Cm Ab Fm Gm). Bas je marš formacije.
  'garbage-collector': {
    bpm: 112,
    root: 48,
    scale: 'minor',
    chords: [0, 5, 3, 4],
    echo: 0.75,
    layers: [
      { inst: 'darkpad', mode: 'stack', pattern: '0---------------' },
      { inst: 'pluck', mode: 'chord', pattern: '0..2..1..3..2...', octave: 1, vol: 0.6 },
      { inst: 'kick', pattern: 'x.......x.......', min: 1, vol: 0.85 },
      { inst: 'hat', pattern: '..o...o...o...o.', min: 1 },
      { inst: 'snare', pattern: '....x.......x...', min: 2, vol: 0.8 },
      { inst: 'sub', mode: 'chord', pattern: '0-------0-------', octave: -1, min: 2, vol: 0.8 },
      { inst: 'hat', pattern: 'oooooooooooooooo', urgent: true },
    ],
  },

  // WebStorm / Web Stack Memory: lo-fi za razmišljanje, septakordi u F-duru (Fmaj7 Dm7 Gm7 C7).
  'web-stack-memory': {
    bpm: 84,
    root: 53,
    scale: 'major',
    seventh: true,
    chords: [0, 5, 1, 4],
    swing: 0.22,
    echo: 0.75,
    layers: [
      { inst: 'keys', mode: 'stack', pattern: '0-----0---------' },
      { inst: 'sub', mode: 'chord', pattern: '0-----0-..2-....', octave: -1, min: 1 },
      { inst: 'kick', pattern: 'x......x.x......', min: 1, vol: 0.75 },
      { inst: 'rim', pattern: '....x.......x...', min: 1 },
      { inst: 'hat', pattern: 'o.o.o.o.o.o.o.o.', min: 1, vol: 0.8 },
      {
        inst: 'bell',
        mode: 'scale',
        octave: 1,
        min: 2,
        pattern: ['....9-7-4-------', '....8-7-5-------', '....7-5-3-------', '....6-4-1---2---'],
      },
      { inst: 'shaker', pattern: 'oooooooooooooooo', urgent: true },
    ],
  },

  // DataGrip / Query Racer: fokusiran minimal techno u d-dorskom, sa malo mesta za zvuk tastature.
  'query-racer': {
    bpm: 116,
    root: 50,
    scale: 'dorian',
    chords: [0, 3, 0, 6],
    echo: 0.75,
    layers: [
      { inst: 'pad', mode: 'stack', pattern: '0---------------', vol: 0.9 },
      { inst: 'pluck', mode: 'chord', pattern: '0..2..1..3..2..1', octave: 1, vol: 0.8 },
      { inst: 'kick', pattern: 'x...x...x...x...', min: 1, vol: 0.7 },
      { inst: 'bass', mode: 'chord', pattern: '0..0..0.0..0..3.', octave: -1, min: 1, vol: 0.85 },
      { inst: 'shaker', pattern: 'oooooooooooooooo', min: 1, vol: 0.7 },
      { inst: 'rim', pattern: '...x..x....x..x.', min: 2 },
      { inst: 'clap', pattern: '....x.......x...', urgent: true },
    ],
  },

  // Air / Agent Chase: potera, brzi arpeđo i pulsirajući bas u h-molu (Bm Em G F#m).
  'agent-chase': {
    bpm: 140,
    root: 47,
    scale: 'minor',
    chords: [0, 3, 5, 4],
    echo: 0.5,
    layers: [
      { inst: 'sqpluck', mode: 'chord', pattern: '0123012301230123', octave: 1 },
      { inst: 'pad', mode: 'stack', pattern: '0---------------', vol: 1, max: 0 },
      { inst: 'bass', mode: 'chord', pattern: '0.0.3.0.0.0.3.2.', octave: -1, min: 1 },
      { inst: 'kick', pattern: 'x...x...x...x...', min: 1 },
      { inst: 'snare', pattern: '....x.......x...', min: 1, vol: 0.8 },
      { inst: 'hat', pattern: '..x...x...x...x.', min: 1 },
      {
        inst: 'lead',
        mode: 'scale',
        octave: 1,
        min: 2,
        pattern: ['7-6-4-6-7---4---', '6-5-3-5-6---3---', '5-4-2-4-5---7---', '4-3-1-3-4---8---'],
      },
      { inst: 'hat', pattern: 'oooooooooooooooo', urgent: true },
    ],
  },
  // Rider / Inheritance Run: vožnja noću, outrun synthwave u f#-molu (F#m D A E) sa basom u osminama.
  'inheritance-run': {
    bpm: 128,
    root: 54,
    scale: 'minor',
    chords: [0, 5, 2, 6],
    echo: 0.75,
    layers: [
      { inst: 'pad', mode: 'stack', pattern: '0---------------', vol: 0.9 },
      { inst: 'sqpluck', mode: 'chord', pattern: '0.2.1.3.0.2.1.3.', octave: 1, vol: 0.7 },
      { inst: 'bass', mode: 'chord', pattern: '0.0.0.0.0.0.0.2.', octave: -1, min: 1 },
      { inst: 'kick', pattern: 'x...x...x...x...', min: 1 },
      { inst: 'snare', pattern: '....x.......x...', min: 1, vol: 0.8 },
      { inst: 'openhat', pattern: '..x...x...x...x.', min: 1 },
      {
        inst: 'lead',
        mode: 'scale',
        octave: 1,
        min: 2,
        pattern: ['4---2---4-5-7---', '5---4---2---0---', '2---4---5-4-2---', '6---5---4---2---'],
      },
      { inst: 'hat', pattern: 'oooooooooooooooo', urgent: true },
    ],
  },
}
