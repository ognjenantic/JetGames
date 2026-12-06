import { spriteCols, spriteRows } from './sprites.js'

/*
 * Logika Garbage Collector-a (Space Invaders), bez React-a i DOM-a.
 *
 * Sve koordinate su u "svetu" world.width x world.height (x, y su centri objekata,
 * osim hitaca kojima je y gornja ivica); renderer svet skalira na canvas.
 * Svet bira createWorld() po obliku table: položena tabla je 960x600 sa 10 kolona,
 * a uspravna (telefon) uži i viši svet sa 6 kolona, pa su objekti krupniji.
 * update() vraća niz događaja, a komponenta ih pretvara u skor, zvuk i efekte.
 *
 * Događaji: shoot, kill, damage, catch, erode, miss, ufo-spawn, ufo,
 *           hit, die { cause: 'oom' | 'lives' }, wave, wave-start, march,
 *           drop, power { kind }, power-end, shield-break, fullgc, event { id }, crash
 *
 * Power-upi (kapsule ispadaju iz uništenih objekata, kupe se brodom):
 *   rapid   Parallel GC     dupli brzi hitac
 *   spread  G1 Regions      lepeza od tri hica
 *   pierce  ZGC             hici prolaze kroz objekte i bunkere
 *   freeze  Stop-the-World  formacija, izuzeci i ronioci stoje
 *   shield  SoftReference   štit koji primi jedan pogodak
 *   fullgc  Full GC         odmah briše najniži red i sve izuzetke
 *   life    -Xmx            +1 život (samo kad je neki izgubljen)
 *
 * Nasumični događaji (na ~10 s, bez ponavljanja zaredom):
 *   divers  NullPointerException  objekti se odvajaju i obrušavaju na brod
 *   storm   Exception storm       kiša izuzetaka sa najavom gde padaju
 *   golden  HotSpot               zlatni objekti: ×5 poena, prvi uništen ispusti kapsulu
 *   alloc   Allocation spike      novi red objekata iznad formacije
 *   supply  JIT warmup            kapsula pada sa vrha
 */

export const PX = 3.4 // veličina jednog piksela protivnika u jedinicama sveta
export const PLAYER_PX = 3.2
export const UFO_PX = 3.2

export const START_LIVES = 3
export const INTRO = 1 // sekunde ulaska formacije
export const WAVE_PAUSE = 1.5

/** Trajanje power-upova sa tajmerom, u sekundama. */
export const POWER_TIME = { rapid: 7, spread: 7, pierce: 6, freeze: 3.5 }
export const POWERS = {
  rapid: { label: 'Parallel GC', short: '×2' },
  spread: { label: 'G1 Regions', short: 'G1' },
  pierce: { label: 'ZGC', short: 'Z' },
  freeze: { label: 'Stop-the-World', short: '||' },
  shield: { label: 'SoftReference', short: '{ }' },
  fullgc: { label: 'Full GC', short: 'GC' },
  life: { label: '-Xmx', short: '+1' },
}
const POWER_WEIGHTS = { rapid: 3, spread: 3, pierce: 2.5, freeze: 2, shield: 2, fullgc: 1.5, life: 1 }

export const EVENTS = {
  divers: { title: 'NullPointerException', sub: 'objekti se obrušavaju!' },
  storm: { title: 'Exception storm', sub: 'pazi gde padaju izuzeci' },
  golden: { title: 'HotSpot', sub: 'zlatni objekti ×5 + power-up' },
  alloc: { title: 'Allocation spike', sub: 'novi objekti na heap-u' },
  supply: { title: 'JIT warmup', sub: 'pokupi kapsulu' },
}
export const PICKUP = { w: 40, h: 22 }
export const DIVE_BONUS = 2
export const GOLD_BONUS = 5

const PLAYER_SPEED = 470
const PLAYER_W = spriteCols('player') * PLAYER_PX
const PLAYER_H = spriteRows('player') * PLAYER_PX
const SHOT = { w: 4, h: 18, speed: 920 }
const COOLDOWN = 0.3
const RAPID_COOLDOWN = 0.14
// Uspravna tabla (telefon) ima uzanu formaciju koju prst stalno gađa, pa se tamo puca sporije.
const PORTRAIT_COOLDOWN = 0.38
const PORTRAIT_RAPID_COOLDOWN = 0.18
const MAX_SHOTS = 2
// Kratak tap na pucanje se pamti ovoliko sekundi: ne gubi se ni kad je pritisnut i pušten
// između dva frejma, ni kad stigne malo pre kraja cooldown-a.
const FIRE_BUFFER = 0.15
const BOLT = { w: 10, h: 22 }
const INVULN = 1.8
const CATCH_POINTS = 15
// Kapsule su retke: mala šansa po objektu, najviše jedna nasumična na ekranu i
// bar DROP_GAP sekundi između dve nasumične (HotSpot i JIT warmup su zagarantovani).
const DROP_CHANCE = 0.04
const DIVE_DROP_CHANCE = 0.12
const UFO_DROP_CHANCE = 0.25
const DROP_GAP = 7 // s
const PICKUP_SPEED = 125
const SPREAD_VX = 230
const WARN_TIME = 0.75 // najava pre nego što izuzetak iz oluje padne

const ROW_KINDS = ['dimm', 'cup', 'cup', 'chip', 'chip']
// Uspravna tabla koristi dodatnu visinu za još redova (6 kolona je samo 30 objekata).
const TALL_ROW_KINDS = ['dimm', 'dimm', 'cup', 'cup', 'cup', 'chip', 'chip']
const GAP_Y = 46
const EDGE = 20
const DROP = 14

export const KINDS = {
  chip: { points: 10, hp: 1 },
  cup: { points: 20, hp: 1 },
  dimm: { points: 40, hp: 2 },
}
const UFO_POINTS = [100, 150, 200, 300]

export const BUNKER = { cols: 20, rows: 13, cell: 4.5 }
const BUNKER_W = BUNKER.cols * BUNKER.cell
const BUNKER_H = BUNKER.rows * BUNKER.cell

/** Množilac za combo: x1, pa +0.5 na svakih 5 pogodaka zaredom, najviše x3. */
export const comboMultiplier = (combo) => Math.min(3, 1 + Math.floor(combo / 5) * 0.5)

const rand = (min, max) => min + Math.random() * (max - min)
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0

const PORTRAIT = { width: 520, minHeight: 600, maxHeight: 920 }

/**
 * Svet za tablu veličine boxW x boxH (bira se jednom, na početku partije).
 * Položena tabla: 960x600, formacija od 10 kolona, 4 bunkera.
 * Uspravna tabla (telefon): širina 520, visina prati oblik table (600–920), formacija od 6 kolona,
 * 3 bunkera; tako je svet skaliran skoro duplo krupnije nego 960x600 u uskoj traci.
 * Dodatna visina daje do 2 reda više (do 7 redova, 2 reda dimm), a kolektor puca sporije,
 * da talas ne bude gotov za nekoliko sekundi.
 * Brod, bunkeri i OOM linija su vezani za dno, a formacija i tanjir se spuštaju za deo dodatne
 * visine (umanjeno za dodatne redove, pa donji red stoji kao i ranije), da razmak do broda ne bude prevelik.
 */
export function createWorld(boxW, boxH) {
  const portrait = boxW > 0 && boxH > boxW * 1.15
  const width = portrait ? PORTRAIT.width : 960
  const height = portrait
    ? Math.round(clamp((PORTRAIT.width * boxH) / boxW, PORTRAIT.minHeight, PORTRAIT.maxHeight))
    : 600
  const extra = height - 600
  const playerY = height - 60
  const extraRows = portrait ? clamp(Math.floor(extra / 120), 0, 2) : 0
  const rowKinds = extraRows ? TALL_ROW_KINDS.slice(2 - extraRows) : ROW_KINDS
  const formationY = 72 + Math.round(extra * 0.55) - extraRows * GAP_Y
  return {
    portrait,
    width,
    height,
    cols: portrait ? 6 : 10,
    rowKinds,
    cooldown: portrait ? PORTRAIT_COOLDOWN : COOLDOWN,
    rapidCooldown: portrait ? PORTRAIT_RAPID_COOLDOWN : RAPID_COOLDOWN,
    gapX: portrait ? 58 : 64,
    bunkers: portrait ? 3 : 4,
    playerY,
    groundY: height - 28,
    oomY: playerY - 34, // donja ivica formacije ne sme da pređe ovu liniju
    bunkerY: height - 172,
    formationY,
    ufoY: Math.min(34 + Math.round(extra * 0.3), formationY - 38),
  }
}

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

const makeBunkers = (world) =>
  Array.from({ length: world.bunkers }, (_, i) => ({
    x: (world.width * (i + 1)) / (world.bunkers + 1) - BUNKER_W / 2,
    y: world.bunkerY,
    cells: bunkerCells(),
  }))

export function createEngine(world = createWorld(960, 600)) {
  // Mere sveta su stalne za celu partiju, pa se ovde zovu kao konstante.
  const { width: WORLD_W, height: WORLD_H, playerY: PLAYER_Y, oomY: OOM_Y, cols: COLS, gapX: GAP_X } = world
  const player = { x: WORLD_W / 2, alive: true, invuln: 0, flash: 0 }
  const keys = { left: false, right: false, fire: false }
  let target = null // x sveta ka kome kolektor ide (prst na telefonu), null = tasteri
  let lastDir = 0 // poslednji pritisnut pravac (-1 levo, 1 desno), kad se drže oba
  let fireBuffer = 0
  let shots = []
  let bolts = []
  let invaders = []
  let bunkers = makeBunkers(world)
  let ufo = null
  let formation = { dx: 0, dy: 0, dir: 1, drop: 0 }

  let elapsed = 0
  let lastDrop = -Infinity // elapsed poslednje kapsule
  let hotspotDrop = false // prvi uništen zlatni objekat HotSpot-a ispusti kapsulu
  let wave = 1
  let total = 0
  let intro = 0
  let pause = 0
  let cooldown = 0
  const powers = { rapid: 0, spread: 0, pierce: 0, freeze: 0 }
  let shield = false
  let pickups = []
  let warnings = []
  let storm = 0
  let stormIn = 0
  let eventIn = rand(6, 8)
  let lastEvent = null
  let diveIn = 0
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
    dives: 0,
    golden: 0,
    powerups: {},
    events: [],
  }

  function spawnWave() {
    invaders = []
    const startY = world.formationY + Math.min(wave - 1, 4) * 18
    const x0 = (WORLD_W - (COLS - 1) * GAP_X) / 2
    world.rowKinds.forEach((kind, row) => {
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
      if (inv.dive) continue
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
      if (box.y1 < world.bunkerY) continue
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

  /** Jedna salva: dupla sa Parallel GC, lepeza sa G1 Regions (mogu zajedno). */
  function volley() {
    const offsets = powers.rapid > 0 ? [-12, 12] : [0]
    const spreads = powers.spread > 0 ? [-SPREAD_VX, 0, SPREAD_VX] : [0]
    const out = []
    for (const dx of offsets) for (const vx of spreads) out.push({ dx, vx })
    return out
  }

  function fire(events, salvo) {
    const nose = PLAYER_Y - PLAYER_H / 2 - SHOT.h
    const pierce = powers.pierce > 0
    for (const { dx, vx } of salvo) {
      shots.push({ x: player.x + dx, y: nose, vx, pierce, hits: pierce ? new Set() : null, scored: false })
    }
    stats.shots += salvo.length
    cooldown = powers.rapid > 0 ? world.rapidCooldown : world.cooldown
    player.flash = 0.08
    events.push({ type: 'shoot' })
  }

  function updatePlayer(dt, events) {
    player.invuln = Math.max(0, player.invuln - dt)
    player.flash = Math.max(0, player.flash - dt)
    if (!player.alive) return
    const half = PLAYER_W / 2 + 6
    if (target !== null) {
      // Dodir: kolektor ide ka prstu istom brzinom kao sa tastera, bez preletanja cilja.
      const reach = PLAYER_SPEED * dt
      player.x = clamp(player.x + clamp(target - player.x, -reach, reach), half, WORLD_W - half)
    } else {
      const dir = keys.left && keys.right ? lastDir : (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
      player.x = clamp(player.x + dir * PLAYER_SPEED * dt, half, WORLD_W - half)
    }
    cooldown -= dt
    const salvo = volley()
    const limit = (powers.rapid > 0 ? MAX_SHOTS * 2 : MAX_SHOTS) * salvo.length
    if ((keys.fire || fireBuffer > 0) && cooldown <= 0 && shots.length + salvo.length <= limit) {
      fire(events, salvo)
      fireBuffer = 0
    }
    fireBuffer = Math.max(0, fireBuffer - dt)
  }

  /** Uništen objekat: poeni sa combo-om, bonus za ronioca i zlatni, ponekad kapsula. */
  function destroy(target, events) {
    let points = KINDS[target.kind].points * comboMultiplier(combo)
    if (target.dive) points *= DIVE_BONUS
    if (target.gold) points *= GOLD_BONUS
    points = Math.round(points)
    combo++
    stats.maxCombo = Math.max(stats.maxCombo, combo)
    stats.collected++
    stats.byKind[target.kind]++
    if (target.dive) stats.dives++
    if (target.gold) stats.golden++
    invaders = invaders.filter((inv) => inv !== target)
    events.push({
      type: 'kill',
      x: target.x,
      y: target.y,
      kind: target.kind,
      points,
      combo,
      gold: !!target.gold,
      dive: !!target.dive,
    })
    if (target.gold && hotspotDrop) {
      hotspotDrop = false
      dropPickup(target.x, target.y, events)
    } else if (Math.random() < (target.dive ? DIVE_DROP_CHANCE : DROP_CHANCE) && canDrop()) {
      dropPickup(target.x, target.y, events)
    }
  }

  function updateShots(dt, events) {
    const kept = []
    for (const shot of shots) {
      const prevBottom = shot.y + SHOT.h
      shot.y -= SHOT.speed * dt
      shot.x += shot.vx * dt
      const box = { x0: shot.x - SHOT.w / 2, x1: shot.x + SHOT.w / 2, y0: shot.y, y1: prevBottom }

      if (shot.y + SHOT.h < 0 || shot.x < -10 || shot.x > WORLD_W + 10) {
        if (!shot.scored) breakCombo(events)
        continue
      }

      // ZGC hici prolaze kroz bunkere bez oštećenja.
      if (!shot.pierce) {
        const wall = bunkerContact(box.x0, box.x1, prevBottom, shot.y)
        if (wall) {
          erode(wall, 2)
          events.push({ type: 'erode', x: wall.x, y: wall.y, up: true })
          breakCombo(events)
          continue
        }
      }

      const bolt = bolts.find((b) => overlaps(box, { x0: b.x - BOLT.w / 2, x1: b.x + BOLT.w / 2, y0: b.y, y1: b.y + BOLT.h }))
      if (bolt) {
        bolts = bolts.filter((b) => b !== bolt)
        stats.caught++
        shot.scored = true
        events.push({ type: 'catch', x: bolt.x, y: bolt.y + BOLT.h / 2, points: CATCH_POINTS })
        if (!shot.pierce) continue
      }

      // Pogađa se najniži protivnik na putanji (prvi na koga hitac naiđe).
      let target = null
      for (const inv of invaders) {
        if (shot.hits?.has(inv.id)) continue
        if (overlaps(box, rectOf(inv)) && (!target || inv.y > target.y)) target = inv
      }
      if (target) {
        stats.hits++
        shot.scored = true
        target.hp--
        if (target.hp > 0) {
          target.flash = 0.12
          events.push({ type: 'damage', x: target.x, y: target.y, kind: target.kind })
        } else {
          destroy(target, events)
        }
        if (!shot.pierce) continue
        shot.hits.add(target.id)
      }

      if (ufo && overlaps(box, rectOf(ufo))) {
        const points = UFO_POINTS[Math.floor(Math.random() * UFO_POINTS.length)]
        stats.hits++
        stats.ufos++
        shot.scored = true
        events.push({ type: 'ufo', x: ufo.x, y: ufo.y, points })
        // System.gc() uvek daje Parallel GC, a ponekad ispusti i kapsulu.
        grant('rapid', events)
        if (Math.random() < UFO_DROP_CHANCE && canDrop()) dropPickup(ufo.x, ufo.y, events)
        ufo = null
        if (!shot.pierce) continue
      }

      kept.push(shot)
    }
    shots = kept
  }

  /* ---------- power-upi ---------- */

  function rollPower() {
    const pool = Object.entries(POWER_WEIGHTS).filter(([kind]) => kind !== 'life' || lives < START_LIVES)
    let r = Math.random() * pool.reduce((sum, [, w]) => sum + w, 0)
    for (const [kind, w] of pool) {
      r -= w
      if (r <= 0) return kind
    }
    return pool[0][0]
  }

  /** Nasumična kapsula sme samo kad nijedna ne pada i prošlo je DROP_GAP od poslednje. */
  const canDrop = () => pickups.length === 0 && elapsed - lastDrop >= DROP_GAP

  function dropPickup(x, y, events, kind = rollPower()) {
    lastDrop = elapsed
    pickups.push({ id: nextId++, kind, x: clamp(x, 30, WORLD_W - 30), y, vy: PICKUP_SPEED, age: 0 })
    events.push({ type: 'drop', x, y, kind })
  }

  /** Primeni power-up (pokupljen ili dobijen od System.gc()). */
  function grant(kind, events) {
    stats.powerups[kind] = (stats.powerups[kind] ?? 0) + 1
    if (kind in POWER_TIME) powers[kind] = POWER_TIME[kind]
    if (kind === 'shield') shield = true
    if (kind === 'life') lives = Math.min(START_LIVES, lives + 1)
    events.push({ type: 'power', kind, x: player.x, y: PLAYER_Y })
    if (kind === 'fullgc') fullGc(events)
  }

  /** Full GC: talas briše sve izuzetke i ceo najniži red formacije. */
  function fullGc(events) {
    const caught = bolts.length
    bolts = []
    warnings = []
    const parked = invaders.filter((inv) => !inv.dive)
    const lowRow = parked.length ? Math.max(...parked.map((inv) => inv.hy)) : null
    const victims = invaders.filter((inv) => inv.dive || inv.hy === lowRow)
    const kills = []
    let points = caught * CATCH_POINTS
    for (const inv of victims) {
      const value = KINDS[inv.kind].points * (inv.gold ? GOLD_BONUS : 1)
      points += value
      stats.collected++
      stats.byKind[inv.kind]++
      kills.push({ x: inv.x, y: inv.y, kind: inv.kind })
    }
    invaders = invaders.filter((inv) => !victims.includes(inv))
    events.push({ type: 'fullgc', kills, points })
  }

  function updatePickups(dt, events) {
    const ship = { x0: player.x - PLAYER_W / 2 - 6, x1: player.x + PLAYER_W / 2 + 6, y0: PLAYER_Y - PLAYER_H, y1: PLAYER_Y + PLAYER_H }
    const kept = []
    for (const p of pickups) {
      p.age += dt
      p.y += p.vy * dt
      if (p.y - PICKUP.h / 2 > WORLD_H) continue
      const box = { x0: p.x - PICKUP.w / 2, x1: p.x + PICKUP.w / 2, y0: p.y - PICKUP.h / 2, y1: p.y + PICKUP.h / 2 }
      if (player.alive && overlaps(box, ship)) {
        grant(p.kind, events)
        continue
      }
      kept.push(p)
    }
    pickups = kept
  }

  /* ---------- nasumični događaji ---------- */

  function canAlloc() {
    const parked = invaders.filter((inv) => !inv.dive)
    if (!parked.length) return false
    const top = Math.min(...parked.map((inv) => inv.hy)) - GAP_Y
    const bottom = Math.max(...parked.map((inv) => inv.y + inv.h / 2))
    return top + formation.dy >= 64 && bottom < OOM_Y - 120
  }

  function startEvent(events) {
    const options = ['divers', 'storm', 'golden', 'supply']
    if (canAlloc()) options.push('alloc')
    const pool = options.filter((id) => id !== lastEvent)
    const id = pool[Math.floor(Math.random() * pool.length)]
    lastEvent = id
    stats.events.push(id)

    if (id === 'divers') {
      launchDivers(Math.min(2 + Math.floor(wave / 2), 4))
    } else if (id === 'storm') {
      storm = 4.5
      stormIn = 0.3
    } else if (id === 'golden') {
      hotspotDrop = true
      const pool2 = invaders.filter((inv) => !inv.gold && !inv.dive)
      for (let i = 0; i < 3 && pool2.length; i++) {
        const [inv] = pool2.splice(Math.floor(Math.random() * pool2.length), 1)
        inv.gold = true
        inv.hp = 1
      }
    } else if (id === 'alloc') {
      const parked = invaders.filter((inv) => !inv.dive)
      const hy = Math.min(...parked.map((inv) => inv.hy)) - GAP_Y
      const x0 = (WORLD_W - (COLS - 1) * GAP_X) / 2
      for (let col = 0; col < COLS; col++) {
        invaders.push({
          id: nextId++,
          kind: 'chip',
          col,
          hx: x0 + col * GAP_X,
          hy,
          x: 0,
          y: 0,
          w: spriteCols('chip') * PX,
          h: spriteRows('chip') * PX,
          hp: 1,
          flash: 0,
          appear: 0,
        })
      }
      total += COLS
      placeInvaders()
    } else if (id === 'supply') {
      dropPickup(rand(120, WORLD_W - 120), -20, events)
    }
    events.push({ type: 'event', id })
  }

  /** Ronioci: objekti sa dna formacije se odvajaju i obrušavaju ka brodu. */
  function launchDivers(count) {
    const bottom = new Map()
    for (const inv of invaders) {
      if (inv.dive) continue
      const current = bottom.get(inv.col)
      if (!current || inv.hy > current.hy) bottom.set(inv.col, inv)
    }
    const pool = [...bottom.values()]
    for (let i = 0; i < count && pool.length > 1; i++) {
      const [inv] = pool.splice(Math.floor(Math.random() * pool.length), 1)
      inv.dive = { phase: 'down', t: 0, vx: 0, wobble: rand(0, Math.PI * 2), delay: i * 0.35 }
    }
  }

  function updateDivers(dt, events) {
    const ship = {
      x0: player.x - PLAYER_W * 0.4,
      x1: player.x + PLAYER_W * 0.4,
      y0: PLAYER_Y - PLAYER_H * 0.4,
      y1: PLAYER_Y + PLAYER_H * 0.5,
    }
    for (const inv of [...invaders]) {
      const d = inv.dive
      if (!d) continue
      if (d.delay > 0) {
        // Kratko "drhtanje" u mestu pre skoka: najava.
        d.delay -= dt
        inv.x = inv.hx + formation.dx + Math.sin(elapsed * 60) * 2
        inv.y = inv.hy + formation.dy
        continue
      }
      d.t += dt
      if (d.phase === 'down') {
        const speed = 190 + wave * 14 + Math.min(d.t, 2) * 60
        const target = clamp(player.x - inv.x, -1, 1)
        d.vx += target * 520 * dt
        d.vx = clamp(d.vx * (1 - dt * 0.8), -260, 260)
        inv.x = clamp(inv.x + d.vx * dt + Math.sin(d.t * 5 + d.wobble) * 90 * dt, 20, WORLD_W - 20)
        inv.y += speed * dt
        if (inv.y > WORLD_H + 30) {
          d.phase = 'back'
          inv.y = -30
        }
        if (player.alive && player.invuln <= 0 && overlaps(rectOf(inv), ship)) {
          invaders = invaders.filter((other) => other !== inv)
          events.push({ type: 'crash', x: inv.x, y: inv.y, kind: inv.kind })
          hitPlayer(events)
          if (dead) return
        }
      } else {
        // Povratak na svoje mesto u formaciji.
        const hx = inv.hx + formation.dx
        const hy = inv.hy + formation.dy
        const dx = hx - inv.x
        const dy = hy - inv.y
        const dist = Math.hypot(dx, dy)
        const step = 300 * dt
        if (dist <= step) {
          inv.dive = null
          inv.x = hx
          inv.y = hy
        } else {
          inv.x += (dx / dist) * step
          inv.y += (dy / dist) * step
        }
      }
    }
  }

  function updateStorm(dt) {
    for (const w of warnings) w.t -= dt
    for (const w of warnings.filter((w) => w.t <= 0)) {
      bolts.push({ id: nextId++, x: w.x, y: -BOLT.h, vy: 380 + wave * 15 })
    }
    warnings = warnings.filter((w) => w.t > 0)
    if (storm <= 0) return
    storm -= dt
    stormIn -= dt
    if (stormIn <= 0) {
      // Pola izuzetaka pada blizu broda, da oluja ne bi bila samo pozadina.
      const x = Math.random() < 0.5 ? player.x + rand(-80, 80) : rand(30, WORLD_W - 30)
      warnings.push({ x: clamp(x, 20, WORLD_W - 20), t: WARN_TIME })
      stormIn = rand(0.22, 0.38)
    }
  }

  function updateEvents(dt, events) {
    if (intro > 0) return
    eventIn -= dt
    if (eventIn <= 0 && invaders.length > 6) {
      startEvent(events)
      eventIn = rand(8.5, 11.5)
    }
    // Pojedinačni ronioci se javljaju i van događaja, češće kako vreme odmiče.
    if (elapsed > 20) {
      diveIn -= dt
      if (diveIn <= 0) {
        if (!invaders.some((inv) => inv.dive)) launchDivers(1)
        diveIn = rand(6, 10) - Math.min(elapsed / 20, 3)
      }
    }
  }

  function hitPlayer(events) {
    if (shield) {
      shield = false
      player.invuln = 1
      bolts = []
      events.push({ type: 'shield-break', x: player.x, y: PLAYER_Y })
      return
    }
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
        if (inv.dive) continue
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
    for (const inv of invaders) {
      inv.flash = Math.max(0, inv.flash - dt)
      if (inv.appear !== undefined && inv.appear < 1) inv.appear = Math.min(1, inv.appear + dt * 2.5)
    }

    // Marš: frejm animacije i ton ubrzavaju kako formacija ostaje bez objekata.
    stepIn -= dt
    if (stepIn <= 0) {
      frame ^= 1
      step = (step + 1) % 4
      events.push({ type: 'march', step })
      stepIn = clamp(0.62 - ratio * 0.5 - (wave - 1) * 0.04, 0.09, 0.62)
    }

    invadersEatBunkers()

    const parked = invaders.filter((inv) => !inv.dive)
    if (!parked.length) return
    const lowest = Math.max(...parked.map((inv) => inv.y + inv.h / 2))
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
      for (const inv of parked) {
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
        y: world.ufoY,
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
    /** Telefon: x sveta ka kome kolektor ide (null kada prst nije na tabli). */
    setTarget(x) {
      target = x
    },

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
      for (const kind of Object.keys(powers)) {
        const before = powers[kind]
        powers[kind] = Math.max(0, before - dt)
        if (before > 0 && powers[kind] === 0) events.push({ type: 'power-end', kind })
      }
      // Stop-the-World: sve osim kolektora stoji (izuzeci ostaju u vazduhu i i dalje bole).
      const frozen = powers.freeze > 0
      const worldDt = frozen ? 0 : dt

      updatePlayer(dt, events)
      updateShots(dt, events)
      updatePickups(dt, events)
      if (!dead) updateBolts(worldDt, events)
      if (!dead) updateDivers(worldDt, events)
      if (!dead && !frozen) updateStorm(dt)

      if (pause > 0) {
        pause -= dt
        if (pause <= 0) {
          wave++
          bunkers = makeBunkers(world)
          spawnWave()
          events.push({ type: 'wave-start', wave })
        }
      } else if (!dead) {
        if (invaders.length === 0) {
          stats.waves++
          const bonus = 150 + 50 * wave
          bolts = []
          warnings = []
          storm = 0
          ufo = null
          pause = WAVE_PAUSE
          events.push({ type: 'wave', wave, bonus })
        } else if (!frozen) {
          updateFormation(dt, events)
          updateUfo(dt, events)
          if (!dead) updateEvents(dt, events)
        }
      }
      return events
    },

    view() {
      const parked = invaders.filter((inv) => !inv.dive)
      const lowest = parked.length ? Math.max(...parked.map((inv) => inv.y + inv.h / 2)) : 0
      return {
        player,
        lives,
        powers,
        shield,
        pickups,
        warnings,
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
        shield,
        // Zaokruženo na sekundu, da se statusna traka ne osvežava svaki frejm.
        powers: Object.entries(powers)
          .filter(([, left]) => left > 0)
          .map(([kind, left]) => ({ kind, left: Math.ceil(left) })),
      }
    },

    summary() {
      const learned = []
      if (stats.byKind.chip) learned.push({ term: 'Young Generation', text: 'Novi objekti nastaju u Eden prostoru; većina "umre mlada" i brzo ih počisti Minor GC.' })
      if (stats.byKind.cup) learned.push({ term: 'Old Generation', text: 'Objekti koji prežive više GC ciklusa sele se ovde; čišćenje je ređe i skuplje.' })
      if (stats.byKind.dimm) learned.push({ term: 'Memory leak', text: 'Objekat na koji neko i dalje drži referencu, pa ga GC ne može osloboditi.' })
      if (stats.ufos) learned.push({ term: 'System.gc()', text: 'Samo predlog JVM-u da pokrene Full GC; ne garantuje da će se desiti.' })
      if (stats.caught) learned.push({ term: 'try / catch', text: 'Uhvaćen izuzetak ne ruši program; nehvaćen se penje uz stek poziva.' })
      const got = (kind) => stats.powerups[kind] > 0
      if (got('rapid')) learned.push({ term: 'Parallel GC', text: 'Više niti istovremeno čisti heap; cilj je najveći throughput, uz stop-the-world pauze.' })
      if (got('spread')) learned.push({ term: 'G1 GC', text: 'Deli heap na regione jednake veličine i prvo čisti one sa najviše smeća (Garbage-First). Podrazumevani GC od Jave 9.' })
      if (got('pierce')) learned.push({ term: 'ZGC', text: 'Kolektor niske latencije: skoro sav posao radi konkurentno, pa pauze ostaju ispod milisekunde i na ogromnom heap-u.' })
      if (got('freeze')) learned.push({ term: 'Stop-the-World', text: 'Pauza u kojoj JVM zaustavlja sve niti aplikacije da bi GC bezbedno radio.' })
      if (got('shield')) learned.push({ term: 'SoftReference', text: 'GC čuva takav objekat dok ima memorije, a briše ga tek kada je ponestane; zgodno za keš.' })
      if (got('fullgc')) learned.push({ term: 'Full GC', text: 'Čisti ceo heap (Young i Old Gen); najduža i najskuplja pauza.' })
      if (got('life')) learned.push({ term: '-Xmx', text: 'Opcija JVM-a koja postavlja najveću dozvoljenu veličinu heap-a.' })
      if (stats.events.includes('divers')) learned.push({ term: 'NullPointerException', text: 'Poziv metode ili polja preko reference koja je null.' })
      if (stats.golden) learned.push({ term: 'HotSpot JIT', text: 'JVM prati kod koji se najčešće izvršava ("hot spots") i kompajlira ga u mašinski kod.' })
      if (dead === 'oom') learned.push({ term: 'OutOfMemoryError', text: 'Heap je pun, a GC ne može da oslobodi dovoljno mesta.' })
      return {
        ...stats,
        byKind: { ...stats.byKind },
        powerups: { ...stats.powerups },
        events: [...stats.events],
        accuracy: stats.shots ? Math.round((stats.hits / stats.shots) * 100) : 0,
        wave,
        death: dead,
        learned,
      }
    },
  }
}
