/*
 * Pixel art za Garbage Collector. Svaki sprajt ima dva frejma (animacija marša).
 *
 * Znakovi: '#' glavna boja, 'd' tamnija nijansa, 'k' tamno telo čipa, 'o' belo oko,
 * 'p' zenica, 's' para, 'g' zlatni kontakti, 'l' kap koja curi,
 * 'w' bela crta, 'a'/'b' svetla koja se smenjuju, '.' prazno.
 *
 * Objekti na heap-u (protivnici):
 * - chip: memorijski čip (Young Generation), nožice su pinovi koji "hodaju"
 * - cup:  šolja Java kafe koja se puši (Old Generation, objekat koji dugo živi)
 * - dimm: RAM modul iz kog curi memorija (memory leak); treba ga pogoditi dva puta
 * - ufo:  System.gc(), leteći tanjir koji povremeno preleti vrh
 * - player: kolektor, brod u gradijentu IntelliJ logotipa sa crnim ekranom
 */
export const SPRITES = {
  chip: {
    frames: [
      [
        '.####..####.',
        '.##########.',
        '.#oo####oo#.',
        '.#op####po#.',
        '.##########.',
        '.#kkkkkkkk#.',
        '.##########.',
        '..#.#..#.#..',
        '..#.#..#.#..',
      ],
      [
        '.####..####.',
        '.##########.',
        '.#oo####oo#.',
        '.#po####op#.',
        '.##########.',
        '.#kkkkkkkk#.',
        '.##########.',
        '..#.#..#.#..',
        '.#.#....#.#.',
      ],
    ],
  },
  cup: {
    frames: [
      [
        '...s..s.....',
        '....s..s....',
        '...s..s.....',
        '............',
        '##########..',
        '.#oo##oo####',
        '.#op##po#..#',
        '.########..#',
        '.##dddd#####',
        '..######....',
        '############',
      ],
      [
        '....s..s....',
        '...s..s.....',
        '....s..s....',
        '............',
        '##########..',
        '.#oo##oo####',
        '.#po##op#..#',
        '.########..#',
        '.##dddd#####',
        '..######....',
        '############',
      ],
    ],
  },
  dimm: {
    frames: [
      [
        '.##############.',
        '##kkk#kkkk#kkk##',
        '##kkk#kkkk#kkk##',
        '################',
        '###oo######oo###',
        '###op######po###',
        '######dddd######',
        '################',
        'g.g.g.g..g.g.g.g',
        '.....l..........',
        '................',
      ],
      [
        '.##############.',
        '##kkk#kkkk#kkk##',
        '##kkk#kkkk#kkk##',
        '################',
        '###oo######oo###',
        '###po######op###',
        '######dddd######',
        '################',
        'g.g.g.g..g.g.g.g',
        '................',
        '.....l..........',
      ],
    ],
  },
  ufo: {
    frames: [
      [
        '......####......',
        '....########....',
        '...##########...',
        '.##a##b##a##b##.',
        '################',
        '..###..##..###..',
        '...#........#...',
      ],
      [
        '......####......',
        '....########....',
        '...##########...',
        '.##b##a##b##a##.',
        '################',
        '..###..##..###..',
        '...#........#...',
      ],
    ],
  },
  player: {
    frames: [
      [
        '........#........',
        '.......###.......',
        '.......###.......',
        '......#####......',
        '.....#######.....',
        '.#..##kkkkk##..#.',
        '.#.###kkkkk###.#.',
        '######kwwkk######',
        '#################',
        '##.###########.##',
        '#...#.......#...#',
      ],
    ],
  },
}

export const spriteCols = (name) => SPRITES[name].frames[0][0].length
export const spriteRows = (name) => SPRITES[name].frames[0].length
