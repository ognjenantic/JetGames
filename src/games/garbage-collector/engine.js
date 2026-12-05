import { spriteCols, spriteRows } from './sprites.js'

/*
 * Logika Garbage Collector-a (Space Invaders), bez React-a i DOM-a.
 *
 * Sve koordinate su u "svetu" WORLD_W x WORLD_H (x, y su centri objekata,
 * osim hitaca kojima je y gornja ivica); renderer svet skalira na canvas.
 * update() vraća niz događaja, a komponenta ih pretvara u skor, zvuk i efekte.
 *
 * Događaji: shoot, kill, damage, catch, erode, miss, ufo-spawn, ufo,
 *           hit, die { cause: 'oom' | 'lives' }, wave, wave-start, march
 */

export const WORLD_W = 960
export const WORLD_H = 600

export const PX = 3.4 // veličina jednog piksela protivnika u jedinicama sveta
export const PLAYER_PX = 3.2
export const UFO_PX = 3.2

export const PLAYER_Y = 540
export const GROUND_Y = 572
export const OOM_Y = PLAYER_Y - 34 // donja ivica formacije ne sme da pređe ovu liniju
export const HIT_PENALTY = 100
export const START_LIVES = 3
export const INTRO = 1 // sekunde ulaska formacije
export const WAVE_PAUSE = 1.5
export const RAPID_TIME = 7

const PLAYER_SPEED = 470
const PLAYER_W = spriteCols('player') * PLAYER_PX
const PLAYER_H = spriteRows('player') * PLAYER_PX
const SHOT = { w: 4, h: 18, speed: 920 }
const COOLDOWN = 0.3
const RAPID_COOLDOWN = 0.14
const MAX_SHOTS = 2
// Kratak tap na pucanje se pamti ovoliko sekundi: ne gubi se ni kad je pritisnut i pušten
// između dva frejma, ni kad stigne malo pre kraja cooldown-a.
const FIRE_BUFFER = 0.15
const BOLT = { w: 10, h: 22 }
const INVULN = 1.8
const CATCH_POINTS = 15

const COLS = 10
const ROW_KINDS = ['dimm', 'cup', 'cup', 'chip', 'chip']
const GAP_X = 64
const GAP_Y = 46
const EDGE = 20
const DROP = 14

export const KINDS = {
  chip: { points: 10, hp: 1 },
  cup: { points: 20, hp: 1 },
  dimm: { points: 40, hp: 2 },
}
const UFO_POINTS = [100, 150, 200, 300]

export const BUNKER = { cols: 20, rows: 13, cell: 4.5, y: 428 }
const BUNKER_W = BUNKER.cols * BUNKER.cell
const BUNKER_H = BUNKER.rows * BUNKER.cell

/** Množilac za combo: x1, pa +0.5 na svakih 5 pogodaka zaredom, najviše x3. */
export const comboMultiplier = (combo) => Math.min(3, 1 + Math.floor(combo / 5) * 0.5)

const rand = (min, max) => min + Math.random() * (max - min)
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0

/** Oblik bunkera: zaobljeni gornji uglovi i luk u sredini donje ivice. */
function bunkerCells() {
  const { cols, rows } = BUNKER
  const cells = new Uint8Array(cols * rows)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r < 3 && (c < 3 - r || c > cols - 4 + r)) continue
      const fromCenter = Math.abs(c - (cols - 1) / 2)
      if (r >= rows - 4 && fromCenter < 4) continue
      if (r === rows - 5 && fromCenter < 2) continue
      cells[r * cols + c] = 1
    }
  }
  return cells
}

const makeBunkers = () =>
  [1, 2, 3, 4].map((i) => ({
    x: (WORLD_W * i) / 5 - BUNKER_W / 2,
    y: BUNKER.y,
    cells: bunkerCells(),
  }))

export function createEngine() {
  const player = { x: WORLD_W / 2, alive: true, invuln: 0, flash: 0 }
  const keys = { left: false, right: false, fire: false }
  let lastDir = 0 // poslednji pritisnut pravac (-1 levo, 1 desno), kad se drže oba
  let fireBuffer = 0
  let shots = []
  let bolts = []
  let invaders = []
  let bunkers = makeBunkers()
  let ufo = null
  let formation = { dx: 0, dy: 0, dir: 1, drop: 0 }

  let elapsed = 0
  let wave = 1
  let total = 0
  let intro = 0
  let pause = 0
  let cooldown = 0
  let power = 0
  let fireIn = 1.4
  let ufoIn = rand(12, 18)
  let stepIn = 0.5
  let step = 0
  let frame = 0
  let lives = START_LIVES
  let dead = null
  let nextId = 0

  let combo = 0
  const stats = {
    shots: 0,
    hits: 0,
    collected: 0,
    byKind: { chip: 0, cup: 0, dimm: 0 },
    caught: 0,
    ufos: 0,
    waves: 0,
    livesLost: 0,
    maxCombo: 0,
  }

  function spawnWave() {
    invaders = []
    const startY = 72 + Math.min(wave - 1, 4) * 18
    const x0 = (WORLD_W - (COLS - 1) * GAP_X) / 2
    ROW_KINDS.forEach((kind, row) => {
      for (let col = 0; col < COLS; col++) {
        invaders.push({
          id: nextId++,
          kind,
          col,
          hx: x0 + col * GAP_X,
          hy: startY + row * GAP_Y,
          x: 0,
          y: 0,
          w: spriteCols(kind) * PX,
          h: spriteRows(kind) * PX,
          hp: KINDS[kind].hp,
          flash: 0,
          delay: (row * COLS + col) * 0.011,
        })
      }
    })
    total = invaders.length
    formation = { dx: 0, dy: 0, dir: 1, drop: 0 }
    placeInvaders()
    intro = INTRO
  }

  function placeInvaders() {
    for (const inv of invaders) {
      inv.x = inv.hx + formation.dx
      inv.y = inv.hy + formation.dy
    }
  }

  const rectOf = (o) => ({ x0: o.x - o.w / 2, x1: o.x + o.w / 2, y0: o.y - o.h / 2, y1: o.y + o.h / 2 })

  /** Prva puna ćelija bunkera na putu od yFrom ka yTo, u pravcu kretanja. */
  function bunkerContact(x0, x1, yFrom, yTo) {
    const down = yTo > yFrom
    const top = Math.min(yFrom, yTo)
    const bottom = Math.max(yFrom, yTo)
    const { cols, rows, cell } = BUNKER
    for (const b of bunkers) {
      if (x1 < b.x || x0 > b.x + BUNKER_W || bottom < b.y || top > b.y + BUNKER_H) continue
      const c0 = clamp(Math.floor((x0 - b.x) / cell), 0, cols - 1)
      const c1 = clamp(Math.floor((x1 - b.x) / cell), 0, cols - 1)
      const r0 = clamp(Math.floor((top - b.y) / cell), 0, rows - 1)
      const r1 = clamp(Math.floor((bottom - b.y) / cell), 0, rows - 1)
      for (let i = 0; i <= r1 - r0; i++) {
        const r = down ? r0 + i : r1 - i
        for (let c = c0; c <= c1; c++) {
          if (b.cells[r * cols + c]) return { b, c, r, x: b.x + (c + 0.5) * cell, y: b.y + (r + 0.5) * cell }
        }
      }
    }
    return null
  }

  /** Krater nazubljenih ivica oko pogođene ćelije. */
  function erode({ b, c, r }, radius) {
    const { cols, rows } = BUNKER
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        const rr = r + dr
        const cc = c + dc
        if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue
        const d = dr * dr + dc * dc
        if (d <= (radius - 1) ** 2 || (d <= radius * radius && Math.random() < 0.55)) b.cells[rr * cols + cc] = 0
      }
    }
  }

  /** Formacija koja se spusti do bunkera "jede" ih. */
  function invadersEatBunkers() {
    const { cols, rows, cell } = BUNKER
    for (const inv of invaders) {
      const box = rectOf(inv)
      if (box.y1 < BUNKER.y) continue
      for (const b of bunkers) {
        if (box.x1 < b.x || box.x0 > b.x + BUNKER_W || box.y0 > b.y + BUNKER_H) continue
        const c0 = clamp(Math.floor((box.x0 - b.x) / cell), 0, cols - 1)
        const c1 = clamp(Math.floor((box.x1 - b.x) / cell), 0, cols - 1)
        const r0 = clamp(Math.floor((box.y0 - b.y) / cell), 0, rows - 1)
        const r1 = clamp(Math.floor((box.y1 - b.y) / cell), 0, rows - 1)
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) b.cells[r * cols + c] = 0
      }
    }
  }

  function breakCombo(events) {
    if (combo > 0) events.push({ type: 'miss' })
    combo = 0
  }

  function fire(events) {
    const nose = PLAYER_Y - PLAYER_H / 2 - SHOT.h
    const offsets = power > 0 ? [-12, 12] : [0]
    for (const dx of offsets) shots.push({ x: player.x + dx, y: nose })
    stats.shots += offsets.length
    cooldown = power > 0 ? RAPID_COOLDOWN : COOLDOWN
    player.flash = 0.08
    events.push({ type: 'shoot' })
  }

  function updatePlayer(dt, events) {
    player.invuln = Math.max(0, player.invuln - dt)
    player.flash = Math.max(0, player.flash - dt)
    if (!player.alive) return
    const dir = keys.left && keys.right ? lastDir : (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
    const half = PLAYER_W / 2 + 6
    player.x = clamp(player.x + dir * PLAYER_SPEED * dt, half, WORLD_W - half)
    cooldown -= dt
    const limit = power > 0 ? MAX_SHOTS * 2 : MAX_SHOTS
    if ((keys.fire || fireBuffer > 0) && cooldown <= 0 && shots.length < limit) {
      fire(events)
      fireBuffer = 0
    }
    fireBuffer = Math.max(0, fireBuffer - dt)
  }

  function updateShots(dt, events) {
    const kept = []
    for (const shot of shots) {
      const prevBottom = shot.y + SHOT.h
      shot.y -= SHOT.speed * dt
      const box = { x0: shot.x - SHOT.w / 2, x1: shot.x + SHOT.w / 2, y0: shot.y, y1: prevBottom }

      if (shot.y + SHOT.h < 0) {
        breakCombo(events)
        continue
      }

      const wall = bunkerContact(box.x0, box.x1, prevBottom, shot.y)
      if (wall) {
        erode(wall, 2)
        events.push({ type: 'erode', x: wall.x, y: wall.y, up: true })
        breakCombo(events)
        continue
      }

      const bolt = bolts.find((b) => overlaps(box, { x0: b.x - BOLT.w / 2, x1: b.x + BOLT.w / 2, y0: b.y, y1: b.y + BOLT.h }))
      if (bolt) {
        bolts = bolts.filter((b) => b !== bolt)
        stats.caught++
        events.push({ type: 'catch', x: bolt.x, y: bolt.y + BOLT.h / 2, points: CATCH_POINTS })
        continue
      }

      // Pogađa se najniži protivnik na putanji (prvi na koga hitac naiđe).
      let target = null
      for (const inv of invaders) {
        if (overlaps(box, rectOf(inv)) && (!target || inv.y > target.y)) target = inv
      }
      if (target) {
        stats.hits++
        target.hp--
        if (target.hp > 0) {
          target.flash = 0.12
          events.push({ type: 'damage', x: target.x, y: target.y, kind: target.kind })
        } else {
          const points = Math.round(KINDS[target.kind].points * comboMultiplier(combo))
          combo++
          stats.maxCombo = Math.max(stats.maxCombo, combo)
          stats.collected++
          stats.byKind[target.kind]++
          invaders = invaders.filter((inv) => inv !== target)
          events.push({ type: 'kill', x: target.x, y: target.y, kind: target.kind, points, combo })
        }
        continue
      }

      if (ufo && overlaps(box, rectOf(ufo))) {
        const points = UFO_POINTS[Math.floor(Math.random() * UFO_POINTS.length)]
        stats.hits++
        stats.ufos++
        power = RAPID_TIME
        events.push({ type: 'ufo', x: ufo.x, y: ufo.y, points })
        ufo = null
        continue
      }

      kept.push(shot)
    }
    shots = kept
  }

  function hitPlayer(events) {
    lives--
    stats.livesLost++
    combo = 0
    bolts = []
    player.invuln = INVULN
    events.push({ type: 'hit', x: player.x, y: PLAYER_Y, lives })
    if (lives <= 0) {
      player.alive = false
      die('lives', events)
    }
  }

  function die(cause, events) {
    dead = cause
    events.push({ type: 'die', cause })
  }

  function updateBolts(dt, events) {
    const kept = []
    const ship = {
      x0: player.x - PLAYER_W * 0.4,
      x1: player.x + PLAYER_W * 0.4,
      y0: PLAYER_Y - PLAYER_H * 0.3,
      y1: PLAYER_Y + PLAYER_H * 0.5,
    }
    for (const bolt of bolts) {
      const prevTop = bolt.y
      bolt.y += bolt.vy * dt
      if (bolt.y > WORLD_H) continue

      const wall = bunkerContact(bolt.x - BOLT.w / 2, bolt.x + BOLT.w / 2, prevTop, bolt.y + BOLT.h)
      if (wall) {
        erode(wall, 2)
        events.push({ type: 'erode', x: wall.x, y: wall.y, up: false })
        continue
      }

      const box = { x0: bolt.x - BOLT.w / 2, x1: bolt.x + BOLT.w / 2, y0: bolt.y, y1: bolt.y + BOLT.h }
      if (player.alive && player.invuln <= 0 && overlaps(box, ship)) {
        hitPlayer(events)
        return
      }
      kept.push(bolt)
    }
    bolts = kept
  }

  function updateFormation(dt, events) {
    if (intro > 0) {
      intro = Math.max(0, intro - dt)
      return
    }

    const ratio = 1 - invaders.length / total
    const speed = (30 + (wave - 1) * 7 + elapsed * 0.35) * (1 + ratio * ratio * 3.2)

    if (formation.drop > 0) {
      const d = Math.min(formation.drop, 140 * dt)
      formation.dy += d
      formation.drop -= d
    } else {
      formation.dx += formation.dir * speed * dt
      let minX = Infinity
      let maxX = -Infinity
      for (const inv of invaders) {
        minX = Math.min(minX, inv.hx - inv.w / 2)
        maxX = Math.max(maxX, inv.hx + inv.w / 2)
      }
      if (formation.dir > 0 && maxX + formation.dx > WORLD_W - EDGE) {
        formation.dx = WORLD_W - EDGE - maxX
        formation.dir = -1
        formation.drop = DROP
      } else if (formation.dir < 0 && minX + formation.dx < EDGE) {
        formation.dx = EDGE - minX
        formation.dir = 1
        formation.drop = DROP
      }
    }
    placeInvaders()
    for (const inv of invaders) inv.flash = Math.max(0, inv.flash - dt)

    // Marš: frejm animacije i ton ubrzavaju kako formacija ostaje bez objekata.
    stepIn -= dt
    if (stepIn <= 0) {
      frame ^= 1
      step = (step + 1) % 4
      events.push({ type: 'march', step })
      stepIn = clamp(0.62 - ratio * 0.5 - (wave - 1) * 0.04, 0.09, 0.62)
    }

    invadersEatBunkers()

    const lowest = Math.max(...invaders.map((inv) => inv.y + inv.h / 2))
    if (lowest >= OOM_Y) {
      player.alive = false
      die('oom', events)
      return
    }

    // Izuzeci: puca najniži objekat u nasumičnoj koloni, često baš iznad igrača.
    fireIn -= dt
    const maxBolts = Math.min(2 + wave, 6)
    if (fireIn <= 0 && bolts.length < maxBolts) {
      const bottom = new Map()
      for (const inv of invaders) {
        const current = bottom.get(inv.col)
        if (!current || inv.y > current.y) bottom.set(inv.col, inv)
      }
      const shooters = [...bottom.values()]
      let shooter = shooters[Math.floor(Math.random() * shooters.length)]
      if (Math.random() < 0.45) {
        shooter = shooters.reduce((best, inv) => (Math.abs(inv.x - player.x) < Math.abs(best.x - player.x) ? inv : best))
      }
      bolts.push({
        id: nextId++,
        x: shooter.x,
        y: shooter.y + shooter.h / 2 - 4,
        vy: 240 + wave * 22 + elapsed * 1.4,
      })
      fireIn = rand(0.55, 1.25) / (1 + 0.2 * (wave - 1) + elapsed / 80)
    }
  }

  function updateUfo(dt, events) {
    if (ufo) {
      ufo.x += ufo.dir * 150 * dt
      if (ufo.x < -60 || ufo.x > WORLD_W + 60) ufo = null
      return
    }
    ufoIn -= dt
    if (ufoIn <= 0 && intro <= 0 && invaders.length > 4) {
      const dir = Math.random() < 0.5 ? 1 : -1
      ufo = {
        x: dir > 0 ? -50 : WORLD_W + 50,
        y: 34,
        dir,
        w: spriteCols('ufo') * UFO_PX,
        h: spriteRows('ufo') * UFO_PX,
      }
      ufoIn = rand(14, 22)
      events.push({ type: 'ufo-spawn' })
    }
  }

  spawnWave()

  return {
    setKeys(next) {
      for (const [key, down] of Object.entries(next)) {
        if (down && !keys[key]) {
          if (key === 'left') lastDir = -1
          if (key === 'right') lastDir = 1
          if (key === 'fire') fireBuffer = FIRE_BUFFER
        }
        keys[key] = down
      }
    },

    update(dt) {
      const events = []
      if (dead) return events
      elapsed += dt
      power = Math.max(0, power - dt)

      updatePlayer(dt, events)
      updateShots(dt, events)
      if (!dead) updateBolts(dt, events)

      if (pause > 0) {
        pause -= dt
        if (pause <= 0) {
          wave++
          bunkers = makeBunkers()
          spawnWave()
          events.push({ type: 'wave-start', wave })
        }
      } else if (!dead) {
        if (invaders.length === 0) {
          stats.waves++
          const bonus = 150 + 50 * wave
          bolts = []
          ufo = null
          pause = WAVE_PAUSE
          events.push({ type: 'wave', wave, bonus })
        } else {
          updateFormation(dt, events)
          updateUfo(dt, events)
        }
      }
      return events
    },

    view() {
      const lowest = invaders.length ? Math.max(...invaders.map((inv) => inv.y + inv.h / 2)) : 0
      return {
        player,
        lives,
        power,
        shots,
        bolts,
        invaders,
        ufo,
        bunkers,
        frame,
        elapsed,
        intro,
        pause,
        dead,
        danger: clamp(1 - (OOM_Y - lowest) / 110, 0, 1),
      }
    },

    /** Podaci za statusnu traku (menjaju se retko). */
    hud() {
      return {
        lives,
        wave,
        heap: pause > 0 || total === 0 ? 0 : invaders.length / total,
        power: power > 0,
      }
    },

    summary() {
      const learned = []
      if (stats.byKind.chip) learned.push({ term: 'Young Generation', text: 'Novi objekti nastaju u Eden prostoru; većina "umre mlada" i brzo ih počisti Minor GC.' })
      if (stats.byKind.cup) learned.push({ term: 'Old Generation', text: 'Objekti koji prežive više GC ciklusa sele se ovde; čišćenje je ređe i skuplje.' })
      if (stats.byKind.dimm) learned.push({ term: 'Memory leak', text: 'Objekat na koji neko i dalje drži referencu, pa ga GC ne može osloboditi.' })
      if (stats.ufos) learned.push({ term: 'System.gc()', text: 'Samo predlog JVM-u da pokrene Full GC; ne garantuje da će se desiti.' })
      if (stats.caught) learned.push({ term: 'try / catch', text: 'Uhvaćen izuzetak ne ruši program; nehvaćen se penje uz stek poziva.' })
      if (dead === 'oom') learned.push({ term: 'OutOfMemoryError', text: 'Heap je pun, a GC ne može da oslobodi dovoljno mesta.' })
      return {
        ...stats,
        byKind: { ...stats.byKind },
        accuracy: stats.shots ? Math.round((stats.hits / stats.shots) * 100) : 0,
        wave,
        death: dead,
        learned,
      }
    },
  }
}
