import { useEffect, useRef } from 'react'
import { sfx } from '../../audio/sfx.js'
import { edgeAwayFrom } from '../../game-shell/dock.js'
import { attachSwipe } from '../../game-shell/swipe.js'
import { HEART_PATH } from '../../ui/icons.jsx'

const logoUrls = import.meta.glob('../../assets/agents/*.svg', { eager: true, query: '?url', import: 'default' })
const logoUrl = (id) => logoUrls[`../../assets/agents/${id}.svg`]

/*
 * Agent Chase (Air): kursor skuplja zadatke u lavirintu, a AI agenti ga love.
 * Agenti su tamne pločice u boji agenta sa logotipom iz src/assets/agents/.
 *
 * Igra crta na canvas-u i ima sopstvenu rAF petlju; sesiju samo čita (status) i javlja događaje.
 */

// '#' zid, '.' zadatak. Svi lavirinti su 23x13 (bez slepih ulica), a igrač kreće sa (11, 9).
const MAZES = [
  [
    '#######################',
    '#..........#..........#',
    '#.###.####.#.####.###.#',
    '#.....................#',
    '#.###.#.#######.#.###.#',
    '#.....#....#....#.....#',
    '###.#.####.#.####.#.###',
    '#...#.............#...#',
    '#.###.#.#######.#.###.#',
    '#.....#.........#.....#',
    '#.###.####.#.####.###.#',
    '#.....................#',
    '#######################',
  ],
  [
    '#######################',
    '#.....#.........#.....#',
    '#.###.#.###.###.#.###.#',
    '#.....................#',
    '#.#.###.#######.###.#.#',
    '#.#.....#.....#.....#.#',
    '#...###.#.###.#.###...#',
    '#.#.....#.....#.....#.#',
    '#.#.###.#.###.#.###.#.#',
    '#.....................#',
    '#.###.#.###.###.#.###.#',
    '#.....#.........#.....#',
    '#######################',
  ],
  [
    '#######################',
    '#.....................#',
    '#.#.##.#.#####.#.##.#.#',
    '#.#....#...#...#....#.#',
    '#.####.###.#.###.####.#',
    '#.....................#',
    '#.##.#.##.###.##.#.##.#',
    '#....#...........#....#',
    '#.##.#.###.#.###.#.##.#',
    '#.....................#',
    '#.#.###.#.###.#.###.#.#',
    '#.....................#',
    '#######################',
  ],
]
// Na uspravnoj tabli (telefon) lavirinti se transponuju (13x23), pa i sva polja ispod (start, kućice, tokeni).
let mazes = MAZES
let maze = MAZES[0]
let ROWS = MAZES[0].length
let COLS = MAZES[0][0].length
const transpose = (rows) => Array.from(rows[0], (_, x) => rows.map((row) => row[x]).join(''))

const PLAYER_START = { x: 11, y: 9 }
/*
 * Svaki agent ima svoju ličnost (kao duhovi u Pac-Man-u): `brain` određuje ciljno polje u fazi jurnjave.
 *   direct  (Codex)   ide pravo na igrača, najkraćim putem kroz lavirint.
 *   ambush  (Gemini)  cilja AMBUSH_AHEAD polja ispred kursora i seče ga sa strane.
 *   pincer  (Copilot) cilja tačku simetričnu Codex-u oko polja ispred igrača, pa ga sa Codex-om hvata u klešta.
 *   shy     (Claude)  juri dok je daleko, a bliže od SHY_RADIUS polja se povlači u svoj ugao.
 *   guard   (Junie)   čuva zadatak najbliži igraču, pa ga dočekuje tamo gde ide.
 * U fazi povlačenja (scatter) svako ide u svoj ugao (`corner`).
 * `release`: posle koliko sekundi agent krene; `focus`: koliko često prati cilj (ostalo nasumično, da igra ne bude pretvrda).
 */
const AGENTS = [
  { name: 'Codex', logo: 'codex', color: '#e6e8ec', brain: 'direct', home: { x: 1, y: 1 }, corner: { x: 1, y: 1 }, release: 3, focus: 0.75 },
  { name: 'Gemini', logo: 'gemini', color: '#6ea8ff', brain: 'ambush', home: { x: 21, y: 1 }, corner: { x: 21, y: 1 }, release: 6, focus: 0.8 },
  { name: 'Copilot', logo: 'copilot', color: '#b388ff', brain: 'pincer', home: { x: 1, y: 11 }, corner: { x: 1, y: 11 }, release: 15, focus: 0.8 },
  { name: 'Claude', logo: 'claude', color: '#ff9b6b', brain: 'shy', home: { x: 21, y: 11 }, corner: { x: 21, y: 11 }, release: 25, focus: 0.85 },
  { name: 'Junie', logo: 'junie', color: '#ff4fa3', brain: 'guard', home: { x: 11, y: 3 }, corner: { x: 11, y: 1 }, release: 35, focus: 0.75 },
]
const AMBUSH_AHEAD = 4 // polja
const PINCER_AHEAD = 2 // polja
const SHY_RADIUS = 7 // polja (po putu kroz lavirint)
// Smena faza: povlačenje (scatter) i jurnjava (chase), u sekundama igre; posle poslednje agenti samo jure.
const MODE_SCHEDULE = [
  { mode: 'scatter', time: 5 },
  { mode: 'chase', time: 15 },
  { mode: 'scatter', time: 5 },
  { mode: 'chase', time: 15 },
  { mode: 'scatter', time: 4 },
  { mode: 'chase', time: Infinity },
]

/*
 * Rate limit (power pellet iz Pac-Man-a): četiri tokena u uglovima lavirinta. Kad ga kursor pokupi,
 * svi pušteni agenti dobiju 429: okrenu se, uspore i beže od igrača (`frightened`). Tada se mogu uhvatiti:
 * 100, 200, 400, 800, 1600 za redom uhvaćene u jednom rate limitu. Uhvaćen agent se kao obris vraća u svoju
 * kućicu (`eaten`) i posle kratke pauze ponovo juri. Faze povlačenja/jurnjave stoje dok traje rate limit.
 */
const POWER_SPOTS = [
  { x: 1, y: 3 },
  { x: 21, y: 3 },
  { x: 1, y: 9 },
  { x: 21, y: 9 },
]
const FRIGHT_TIME = 7 // s na prvom nivou
const FRIGHT_TIME_PER_LEVEL = -1
const MIN_FRIGHT_TIME = 4
const FRIGHT_WARNING = 2 // s pred kraj agenti trepću
const FRIGHT_SPEED = 0.55 // deo normalne brzine
const FRIGHT_FLEE = 0.75 // koliko često beži od igrača (ostalo nasumično)
const EATEN_SPEED = 11 // polja u sekundi, povratak u kućicu
const RESPAWN_WAIT = 1 // s u kućici pre nove jurnjave
const CATCH_POINTS = 100 // udvostručava se za svakog sledećeg u istom rate limitu
const POWER_POINTS = 50
const FRIGHT_FILL = '#1f2a4d'
const FRIGHT_STROKE = '#6f8fff'

const DIRS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
]

const PLAYER_SPEED = 6.5 // polja u sekundi
const AGENT_SPEED = 3.9
const AGENT_SPEED_PER_LEVEL = 0.3
const MAX_AGENT_SPEED = 5.6 // agenti su uvek sporiji od igrača
const LIVES = 3
const INVULNERABLE = 3 // s posle udarca
const HIT_RADIUS = 0.5 // u poljima
const LEVEL_BONUS = 250
// Chain: zadaci pokupljeni jedan za drugim. Ako CHAIN_WINDOW s nema novog zadatka
// (npr. hodaš već očišćenim hodnikom), lanac se gasi. Svakih CHAIN_STEP raste množilac.
const CHAIN_WINDOW = 1.5 // s
const CHAIN_STEP = 10
const TASK_POINTS = 10
const chainMultiplier = (chain) => 1 + Math.floor(chain / CHAIN_STEP)
const INTRO_TIME = 1.6 // s
const HUD_HEIGHT = 84 // na punoj veličini; manja tabla dobija manji HUD (hudScale)
// Telefon: polje ne sme biti sitno. Ako ceo lavirint ne staje sa ovolikim poljima, kamera prati
// igrača i vidi se oko ZOOM_VIEW polja po kraćoj strani table (polje najviše MAX_ZOOM_CELL px).
const ZOOM_VIEW = 8
const MAX_ZOOM_CELL = 46
const LATE_TURN = 0.3 // skretanje pritisnuto do ovoliko polja posle raskršća važi za to raskršće
const FONT = '600 13px "JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace'
const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace'
const DANGER = '#ff4d5e'
const heartPath = new Path2D(HEART_PATH)

const isWall = (x, y) => maze[y]?.[x] !== '.'

/** Rastojanje (u poljima) svakog polja od (sx, sy), BFS po prohodnim poljima. */
function distanceMap(sx, sy) {
  const dist = Array.from({ length: ROWS }, () => Array(COLS).fill(Infinity))
  const queue = [[sx, sy]]
  dist[sy][sx] = 0
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i]
    for (const { dx, dy } of DIRS) {
      const nx = x + dx
      const ny = y + dy
      if (!isWall(nx, ny) && dist[ny][nx] === Infinity) {
        dist[ny][nx] = dist[y][x] + 1
        queue.push([nx, ny])
      }
    }
  }
  return dist
}

/** Najbliže prohodno polje (npr. kućica agenta koja je u nekom lavirintu zid). */
function nearestOpen({ x, y }) {
  for (let r = 0; r < COLS; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !isWall(x + dx, y + dy)) return { x: x + dx, y: y + dy }
      }
    }
  }
  return { x, y }
}

/** Entitet se kreće polje po polje: (tx, ty) je polje sa kog kreće, `prog` je napredak ka sledećem. */
const makeEntity = ({ x, y }) => ({ tx: x, ty: y, dx: 0, dy: 0, prog: 0 })
const posOf = (e) => ({ x: e.tx + e.dx * e.prog, y: e.ty + e.dy * e.prog })

export default function AgentChase({ session, product }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const accent = product?.colors.accent ?? '#00dfe3'

    let width = 0
    let height = 0
    const resize = () => {
      const ratio = window.devicePixelRatio || 1
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = width * ratio
      canvas.height = height * ratio
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    // Uspravna tabla: lavirint se okreće za celu partiju (x <-> y), da polja ne budu sitna.
    const portrait = height > width * 1.15
    const flip = (p) => (portrait ? { x: p.y, y: p.x } : p)
    mazes = portrait ? MAZES.map(transpose) : MAZES
    ROWS = mazes[0].length
    COLS = mazes[0][0].length
    const start = flip(PLAYER_START)
    const powerSpots = POWER_SPOTS.map(flip)
    const agentDefs = AGENTS.map((a) => ({ ...a, home: flip(a.home), corner: flip(a.corner) }))

    // Željeni pravac igrača; menja se tasterima, primenjuje se na prvom raskršću.
    let want = { dx: 0, dy: 0 }
    const KEYMAP = {
      ArrowLeft: { dx: -1, dy: 0 },
      KeyA: { dx: -1, dy: 0 },
      ArrowRight: { dx: 1, dy: 0 },
      KeyD: { dx: 1, dy: 0 },
      ArrowUp: { dx: 0, dy: -1 },
      KeyW: { dx: 0, dy: -1 },
      ArrowDown: { dx: 0, dy: 1 },
      KeyS: { dx: 0, dy: 1 },
    }
    const onKeyDown = (event) => {
      const dir = KEYMAP[event.code]
      if (!dir) return
      event.preventDefault()
      want = dir
    }
    window.addEventListener('keydown', onKeyDown)
    // Telefon: prevlačenje prstom po tabli zadaje pravac.
    const SWIPE_DIRS = { left: KEYMAP.ArrowLeft, right: KEYMAP.ArrowRight, up: KEYMAP.ArrowUp, down: KEYMAP.ArrowDown }
    const detachSwipe = attachSwipe(canvas, (dir) => {
      want = SWIPE_DIRS[dir]
    })

    const stats = { tasks: 0, hits: 0, levels: 0, powerups: 0, caught: 0 }
    let tasks // Set "x,y" preostalih zadataka
    let powers // Set "x,y" preostalih rate limit tokena
    let fright = 0 // preostalo vreme rate limita, s
    let frightTotal = 0
    let catches = 0 // uhvaćeni agenti u trenutnom rate limitu
    let homeDist = {} // mapa rastojanja do kućice, po agentu
    let player
    let agents
    let lives = LIVES
    let level = 0
    let intro = INTRO_TIME // pauza sa nazivom nivoa pre početka
    let combo = 0
    let chainTime = 0 // preostalo vreme lanca, s
    let invulnerable = 0
    let flash = 0
    let dist = distanceMap(start.x, start.y)
    let distKey = ''
    let facing = { dx: 0, dy: -1 } // poslednji pravac kretanja igrača (za Gemini i Copilot)
    let guardTarget = start // zadatak najbliži igraču (za Junie)
    let modeIndex = 0
    let modeTime = MODE_SCHEDULE[0].time
    let last = performance.now()
    let frame

    const fillTasks = () => {
      powers = new Set(powerSpots.filter((s) => !isWall(s.x, s.y)).map((s) => `${s.x},${s.y}`))
      tasks = new Set()
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const key = `${x},${y}`
          if (maze[y][x] === '.' && !(x === start.x && y === start.y) && !powers.has(key)) tasks.add(key)
        }
      }
      homeDist = {}
      for (const a of agentDefs) {
        const home = nearestOpen(a.home)
        homeDist[a.name] = distanceMap(home.x, home.y)
      }
    }

    const resetPositions = () => {
      player = makeEntity(start)
      want = { dx: 0, dy: 0 }
      agents = agentDefs.map((a) => ({
        ...a,
        ...makeEntity(nearestOpen(a.home)),
        home: nearestOpen(a.home),
        corner: nearestOpen(a.corner),
        wait: a.release,
        reverse: false,
        state: 'normal', // 'normal' | 'frightened' | 'eaten'
      }))
      fright = 0
      catches = 0
      distKey = ''
      facing = { dx: 0, dy: -1 }
    }

    const publishChain = () =>
      session.getState().setCombo(combo, { multiplier: chainMultiplier(combo), timer: chainTime / CHAIN_WINDOW })

    const setCombo = (value) => {
      combo = value
      chainTime = value > 0 ? CHAIN_WINDOW : 0
      publishChain()
    }

    // Položaj kursora u koordinatama prozora, za iskakuće oznake GameShell-a.
    const playerAt = () => {
      const rect = canvas.getBoundingClientRect()
      const { cell, ox, oy } = layout()
      const { x, y } = posOf(player)
      return { x: rect.left + ox + (x + 0.5) * cell, y: rect.top + oy + (y + 0.5) * cell - cell }
    }

    const images = {}
    for (const a of AGENTS) {
      const img = new Image()
      img.src = logoUrl(a.logo)
      images[a.logo] = img
    }

    maze = mazes[0]
    fillTasks()
    resetPositions()

    const open = (e, dir) => !isWall(e.tx + dir.dx, e.ty + dir.dy)

    const movePlayer = (dt) => {
      const e = player
      // Okretanje u mestu na sredini polja ili obrt usred hodnika.
      if (e.dx === 0 && e.dy === 0) {
        if ((want.dx || want.dy) && open(e, want)) {
          e.dx = want.dx
          e.dy = want.dy
        }
      } else if (want.dx === -e.dx && want.dy === -e.dy && (want.dx || want.dy)) {
        e.tx += e.dx
        e.ty += e.dy
        e.dx = want.dx
        e.dy = want.dy
        e.prog = 1 - e.prog
      } else if (
        (want.dx || want.dy) &&
        want.dx * e.dx + want.dy * e.dy === 0 &&
        e.prog < LATE_TURN &&
        open(e, want)
      ) {
        // Igrač je tek prošao raskršće: skreće kao da je taster pritisnut na vreme.
        e.dx = want.dx
        e.dy = want.dy
      }
      if (e.dx === 0 && e.dy === 0) return

      e.prog += PLAYER_SPEED * dt
      while (e.prog >= 1) {
        e.tx += e.dx
        e.ty += e.dy
        e.prog -= 1
        if ((want.dx || want.dy) && open(e, want)) {
          e.dx = want.dx
          e.dy = want.dy
        } else if (!open(e, { dx: e.dx, dy: e.dy })) {
          e.dx = 0
          e.dy = 0
          e.prog = 0
          break
        }
      }
    }

    const moveAgent = (a, dt) => {
      if (a.wait > 0) {
        a.wait -= dt
        // Agent kreće u poteru: zlokobni "boot" zvuk.
        if (a.wait <= 0) sfx.play('spawn')
        return
      }
      const base = Math.min(AGENT_SPEED + level * AGENT_SPEED_PER_LEVEL, MAX_AGENT_SPEED)
      const speed = a.state === 'eaten' ? EATEN_SPEED : a.state === 'frightened' ? base * FRIGHT_SPEED : base
      if (a.reverse) {
        // Promena faze: agent se okreće nazad usred hodnika (znak igraču da se nešto promenilo).
        a.reverse = false
        if (a.dx || a.dy) {
          a.tx += a.dx
          a.ty += a.dy
          a.dx = -a.dx
          a.dy = -a.dy
          a.prog = 1 - a.prog
        }
      }
      if (a.dx === 0 && a.dy === 0) chooseDir(a)
      a.prog += speed * dt
      while (a.prog >= 1) {
        a.tx += a.dx
        a.ty += a.dy
        a.prog -= 1
        if (a.state === 'eaten' && a.tx === a.home.x && a.ty === a.home.y) {
          // Stigao kući: posle kratke pauze ponovo juri, normalan (ne beži više od ovog rate limita).
          a.state = 'normal'
          a.wait = RESPAWN_WAIT
          a.dx = 0
          a.dy = 0
          a.prog = 0
          return
        }
        chooseDir(a)
      }
    }

    const playerTile = () => {
      const p = posOf(player)
      return { x: Math.round(p.x), y: Math.round(p.y) }
    }

    /** Junie čuva zadatak najbliži igraču (po putu kroz lavirint), a kad ih nema, cilja igrača. */
    const updateGuardTarget = () => {
      let best = null
      let bestDist = Infinity
      for (const t of tasks) {
        const [x, y] = t.split(',').map(Number)
        if (dist[y][x] < bestDist) {
          bestDist = dist[y][x]
          best = { x, y }
        }
      }
      guardTarget = best ?? playerTile()
    }

    /** Ciljno polje agenta u ovom trenutku; `null` znači „najkraćim putem do igrača“. */
    const targetOf = (a) => {
      if (MODE_SCHEDULE[modeIndex].mode === 'scatter') return a.corner
      const p = playerTile()
      switch (a.brain) {
        case 'ambush':
          return { x: p.x + facing.dx * AMBUSH_AHEAD, y: p.y + facing.dy * AMBUSH_AHEAD }
        case 'pincer': {
          const codex = agents.find((o) => o.brain === 'direct')
          const pivot = { x: p.x + facing.dx * PINCER_AHEAD, y: p.y + facing.dy * PINCER_AHEAD }
          if (!codex || codex.wait > 0) return pivot
          const c = posOf(codex)
          return { x: 2 * pivot.x - Math.round(c.x), y: 2 * pivot.y - Math.round(c.y) }
        }
        case 'shy':
          return dist[a.ty][a.tx] > SHY_RADIUS ? null : a.corner
        case 'guard':
          return guardTarget
        default:
          return null
      }
    }

    const chooseDir = (a) => {
      const options = DIRS.filter((d) => open(a, d) && !(d.dx === -a.dx && d.dy === -a.dy && (a.dx || a.dy)))
      const pool = options.length ? options : DIRS.filter((d) => open(a, d))
      const pick = (score) => pool.reduce((best, d) => (score(d) < score(best) ? d : best))
      let choice
      if (a.state === 'eaten') {
        // Obris ide najkraćim putem kući (sme i da se okrene).
        const home = homeDist[a.name]
        const all = DIRS.filter((d) => open(a, d))
        choice = all.reduce((best, d) => (home[a.ty + d.dy][a.tx + d.dx] < home[a.ty + best.dy][a.tx + best.dx] ? d : best))
      } else if (a.state === 'frightened') {
        // Beži: polje najdalje od igrača kroz lavirint, uz malo nasumičnosti kao u originalu.
        choice =
          Math.random() < FRIGHT_FLEE
            ? pick((d) => -dist[a.ty + d.dy][a.tx + d.dx])
            : pool[Math.floor(Math.random() * pool.length)]
      } else if (Math.random() < a.focus) {
        const target = targetOf(a)
        // Bez cilja: najkraći put kroz lavirint. Sa ciljem: kao u Pac-Man-u, polje najbliže cilju vazdušnom linijom.
        const score = target
          ? (d) => (a.tx + d.dx - target.x) ** 2 + (a.ty + d.dy - target.y) ** 2
          : (d) => dist[a.ty + d.dy][a.tx + d.dx]
        choice = pick(score)
      } else {
        choice = pool[Math.floor(Math.random() * pool.length)]
      }
      a.dx = choice.dx
      a.dy = choice.dy
    }

    const agentAt = (a) => {
      const rect = canvas.getBoundingClientRect()
      const { cell, ox, oy } = layout()
      const { x, y } = posOf(a)
      return { x: rect.left + ox + (x + 0.5) * cell, y: rect.top + oy + (y + 0.5) * cell - cell }
    }

    const startFright = () => {
      stats.powerups++
      frightTotal = Math.max(MIN_FRIGHT_TIME, FRIGHT_TIME + level * FRIGHT_TIME_PER_LEVEL)
      fright = frightTotal
      catches = 0
      for (const a of agents) {
        if (a.wait > 0 || a.state === 'eaten') continue
        a.state = 'frightened'
        a.reverse = true
      }
      sfx.play('powerup')
      session.getState().addScore(POWER_POINTS, null)
      session.getState().announce('429 Rate limit', 'Agenti beže, uhvati ih!')
      session.getState().setSummary({ ...stats })
    }

    const endFright = () => {
      fright = 0
      for (const a of agents) if (a.state === 'frightened') a.state = 'normal'
    }

    const onCatch = (a) => {
      const points = CATCH_POINTS * 2 ** catches
      catches++
      stats.caught++
      a.state = 'eaten'
      sfx.play('explode')
      session.getState().addScore(points, `${a.name} 429`, { at: agentAt(a), sub: `+${points}`, points })
      if (catches === AGENTS.length) session.getState().announce('Svi agenti uhvaćeni', 'Too Many Requests')
      session.getState().setSummary({ ...stats })
    }

    const onHit = () => {
      stats.hits++
      lives--
      setCombo(0)
      flash = 1
      sfx.play('hurt')
      // Udarac košta samo život (i chain), skor ne ide unazad, kao u Pac-Man-u.
      session.getState().popup('−1', 'danger', { icon: 'heart', points: 100, at: playerAt() })
      session.getState().fx('shake', { tone: 'danger', strength: 9 })
      session.getState().setSummary({ ...stats })
      if (lives <= 0) {
        session.getState().end('failed', { ...stats })
        return
      }
      invulnerable = INVULNERABLE
      resetPositions()
    }

    const update = (dt) => {
      if (intro > 0) {
        intro -= dt
        return
      }
      invulnerable = Math.max(0, invulnerable - dt)
      flash = Math.max(0, flash - dt * 2.5)

      if (combo > 0) {
        chainTime -= dt
        if (chainTime <= 0) {
          if (combo >= CHAIN_STEP) session.getState().popup(`Chain ${combo} gotov`, 'danger', { at: playerAt() })
          setCombo(0)
        } else {
          publishChain()
        }
      }

      // Rate limit: dok traje, faze stoje.
      if (fright > 0) {
        fright -= dt
        if (fright <= 0) endFright()
      } else {
        modeTime -= dt
      }

      // Smena faza povlačenja i jurnjave; pušteni agenti se pri svakoj promeni okrenu nazad.
      if (modeTime <= 0 && modeIndex < MODE_SCHEDULE.length - 1) {
        modeIndex++
        modeTime = MODE_SCHEDULE[modeIndex].time
        sfx.play(MODE_SCHEDULE[modeIndex].mode === 'chase' ? 'chase' : 'retreat')
        for (const a of agents) if (a.wait <= 0 && a.state === 'normal') a.reverse = true
      }

      movePlayer(dt)
      if (player.dx || player.dy) facing = { dx: player.dx, dy: player.dy }

      // Mapa rastojanja i zadatak koji čuva Junie se osvežavaju kada igrač pređe na novo polje.
      const p = posOf(player)
      const key = `${Math.round(p.x)},${Math.round(p.y)}`
      if (key !== distKey) {
        distKey = key
        dist = distanceMap(Math.round(p.x), Math.round(p.y))
        updateGuardTarget()
      }

      // Skupljanje zadatka kada je igrač blizu sredine polja.
      const cx = Math.round(p.x)
      const cy = Math.round(p.y)
      if (Math.hypot(p.x - cx, p.y - cy) < 0.4 && powers.delete(`${cx},${cy}`)) startFright()
      if (Math.hypot(p.x - cx, p.y - cy) < 0.4 && tasks.delete(`${cx},${cy}`)) {
        stats.tasks++
        setCombo(combo + 1)
        const multiplier = chainMultiplier(combo)
        const points = TASK_POINTS * multiplier
        // Oznaka samo na okruglim lancima, da kursor ne bude zatrpan brojevima.
        const milestone = combo % CHAIN_STEP === 0
        session.getState().addScore(points, milestone ? `Chain ${combo}` : null, {
          at: playerAt(),
          sub: milestone ? `x${multiplier} · +${points} po zadatku` : null,
          points: milestone ? 100 : points,
        })
        // Naizmenično gore-dole, kao "waka" u arkadama.
        sfx.play('pickup', { alt: stats.tasks % 2 === 1 })
        session.getState().setSummary({ ...stats })
        if (tasks.size === 0) {
          // Sledeći nivo: novi lavirint (posle poslednjeg kreće ispočetka, ali agenti ostaju brži).
          level++
          stats.levels = level
          // Očišćen lavirint vraća tajmer na puno: sledeći nivo ima brže agente.
          const gained = session.getState().resetTime()
          session.getState().addScore(LEVEL_BONUS, `Level clear +${LEVEL_BONUS}`, {
            at: playerAt(),
            sub: gained ? 'vreme ↺' : null,
          })
          session.getState().setSummary({ ...stats })
          sfx.play('complete')
          maze = mazes[level % mazes.length]
          fillTasks()
          resetPositions()
          intro = INTRO_TIME
          return
        }
      }

      for (const a of agents) moveAgent(a, dt)

      for (const a of agents) {
        if (a.wait > 0 || a.state === 'eaten') continue
        const ap = posOf(a)
        if (Math.hypot(ap.x - p.x, ap.y - p.y) >= HIT_RADIUS) continue
        if (a.state === 'frightened') {
          onCatch(a)
        } else if (invulnerable === 0) {
          onHit()
          return
        }
      }
    }

    const hudScale = () => Math.max(0.6, Math.min(1, width / 960, height / 640))

    const layout = () => {
      const hud = HUD_HEIGHT * hudScale()
      const viewW = width - 24
      const viewH = height - hud - 12
      const fit = Math.floor(Math.min(viewW / COLS, viewH / ROWS))
      const zoom = Math.floor(Math.min(MAX_ZOOM_CELL, Math.min(viewW, viewH) / ZOOM_VIEW))
      const cell = Math.max(fit, zoom)
      const p = player ? posOf(player) : { x: COLS / 2, y: ROWS / 2 }
      // Po osi: lavirint koji staje je centriran; veći prati igrača, ali ivica lavirinta ne ulazi u kadar.
      const axis = (start, view, cells, at, centered) => {
        const size = cell * cells
        if (size <= view) return centered(size)
        return Math.min(start, Math.max(start + view - size, start + view / 2 - (at + 0.5) * cell))
      }
      return {
        cell,
        hud,
        zoomed: cell > fit,
        ox: axis(12, viewW, COLS, p.x, (size) => (width - size) / 2),
        oy: axis(hud, viewH, ROWS, p.y, (size) => hud + (height - hud - size) / 2),
      }
    }

    const drawAgent = (a, cell, ox, oy) => {
      const { x, y } = posOf(a)
      const cx = ox + (x + 0.5) * cell
      const cy = oy + (y + 0.5) * cell
      const r = cell * 0.38
      if (a.state === 'eaten') {
        // Obris koji se vraća kući: isprekidan okvir u boji agenta i dva oka u pravcu kretanja.
        ctx.save()
        ctx.globalAlpha = 0.55
        ctx.strokeStyle = a.color
        ctx.lineWidth = 1.5
        ctx.setLineDash([3, 3])
        ctx.beginPath()
        ctx.roundRect(cx - r, cy - r, r * 2, r * 2, r * 0.5)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.globalAlpha = 0.95
        for (const side of [-1, 1]) {
          const ex = cx + side * r * 0.38
          ctx.fillStyle = '#dfe1e5'
          ctx.beginPath()
          ctx.arc(ex, cy, r * 0.26, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = FRIGHT_FILL
          ctx.beginPath()
          ctx.arc(ex + a.dx * r * 0.12, cy + a.dy * r * 0.12, r * 0.12, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
        return
      }
      if (a.state === 'frightened') {
        // Rate limit: plava pločica sa „429“; pred kraj trepće belo.
        const warn = fright < FRIGHT_WARNING && Math.floor(fright * 6) % 2 === 0
        ctx.save()
        ctx.shadowColor = FRIGHT_STROKE
        ctx.shadowBlur = 10
        ctx.fillStyle = warn ? '#dfe1e5' : FRIGHT_FILL
        ctx.beginPath()
        ctx.roundRect(cx - r, cy - r, r * 2, r * 2, r * 0.5)
        ctx.fill()
        ctx.shadowBlur = 0
        ctx.strokeStyle = warn ? '#ffffff' : FRIGHT_STROKE
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.fillStyle = warn ? FRIGHT_FILL : '#dfe1e5'
        ctx.font = `700 ${Math.max(8, r * 0.75)}px ${MONO}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('429', cx, cy + 1)
        ctx.restore()
        return
      }
      ctx.save()
      ctx.globalAlpha = a.wait > 0 ? 0.35 : 1
      // Tamna pločica sa svetlećim okvirom u boji agenta; unutra je zvanični logo.
      // U fazi povlačenja agenti slabije sijaju.
      const scatter = MODE_SCHEDULE[modeIndex].mode === 'scatter'
      ctx.shadowColor = a.color
      ctx.shadowBlur = scatter ? 5 : 16
      ctx.fillStyle = '#1e1f22'
      ctx.beginPath()
      ctx.roundRect(cx - r, cy - r, r * 2, r * 2, r * 0.5)
      ctx.fill()
      ctx.shadowBlur = 0
      ctx.strokeStyle = a.color
      ctx.lineWidth = 2
      ctx.stroke()
      const img = images[a.logo]
      if (img.complete && img.naturalWidth > 0) {
        const size = r * 1.35
        ctx.drawImage(img, cx - size / 2, cy - size / 2, size, size)
      }
      ctx.restore()
      ctx.fillStyle = a.color
      ctx.globalAlpha = a.wait > 0 ? 0.5 : 0.9
      ctx.font = `600 ${Math.max(9, cell * 0.24)}px ${MONO}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      ctx.fillText(a.name, cx, cy - r - 4)
      ctx.globalAlpha = 1
    }

    const drawPlayer = (cell, ox, oy) => {
      const { x, y } = posOf(player)
      const cx = ox + (x + 0.5) * cell
      const cy = oy + (y + 0.5) * cell
      const angle = player.dx || player.dy ? Math.atan2(player.dy, player.dx) : -Math.PI / 2
      const r = cell * 0.4
      const blink = invulnerable > 0 && Math.floor(invulnerable * 8) % 2 === 0
      ctx.save()
      ctx.globalAlpha = blink ? 0.35 : 1
      ctx.translate(cx, cy)
      ctx.rotate(angle + Math.PI / 2) // kursor "gleda" u pravcu kretanja
      ctx.shadowColor = accent
      ctx.shadowBlur = 18
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.moveTo(0, -r)
      ctx.lineTo(r * 0.8, r * 0.8)
      ctx.lineTo(0, r * 0.35)
      ctx.lineTo(-r * 0.8, r * 0.8)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    // Zadato skretanje (swipe ili taster) koje čeka raskršće: mala strelica ispred kursora,
    // da se na telefonu vidi da je pokret prihvaćen.
    const drawQueuedTurn = (cell, ox, oy) => {
      if (!(want.dx || want.dy) || (want.dx === player.dx && want.dy === player.dy)) return
      const { x, y } = posOf(player)
      const cx = ox + (x + 0.5 + want.dx * 0.62) * cell
      const cy = oy + (y + 0.5 + want.dy * 0.62) * cell
      const s = cell * 0.16
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(Math.atan2(want.dy, want.dx))
      ctx.globalAlpha = 0.75
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.moveTo(s, 0)
      ctx.lineTo(-s * 0.6, s)
      ctx.lineTo(-s * 0.6, -s)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    const draw = () => {
      ctx.clearRect(0, 0, width, height)
      const { cell, ox, oy, hud, zoomed } = layout()
      // Kada kamera prati igrača, lavirint se ne crta preko HUD-a.
      ctx.save()
      if (zoomed) {
        ctx.beginPath()
        ctx.rect(0, hud - 4, width, height - hud + 4)
        ctx.clip()
      }

      // Zidovi.
      ctx.fillStyle = 'rgba(57,59,64,0.9)'
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          if (!isWall(x, y)) continue
          ctx.beginPath()
          ctx.roundRect(ox + x * cell + 2, oy + y * cell + 2, cell - 4, cell - 4, cell * 0.22)
          ctx.fill()
        }
      }

      // Zadaci.
      ctx.fillStyle = accent
      ctx.globalAlpha = 0.85
      for (const key of tasks) {
        const [x, y] = key.split(',').map(Number)
        const s = cell * 0.16
        ctx.beginPath()
        ctx.roundRect(ox + (x + 0.5) * cell - s, oy + (y + 0.5) * cell - s, s * 2, s * 2, s * 0.5)
        ctx.fill()
      }
      ctx.globalAlpha = 1

      // Rate limit tokeni: veći krug koji pulsira.
      const pulse = 0.8 + 0.2 * Math.sin(performance.now() / 160)
      ctx.save()
      ctx.fillStyle = accent
      ctx.shadowColor = accent
      ctx.shadowBlur = 14 * pulse
      for (const key of powers) {
        const [x, y] = key.split(',').map(Number)
        ctx.beginPath()
        ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, cell * 0.3 * pulse, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()

      for (const a of agents) drawAgent(a, cell, ox, oy)
      drawPlayer(cell, ox, oy)
      drawQueuedTurn(cell, ox, oy)
      ctx.restore()

      if (flash > 0) {
        ctx.fillStyle = `rgba(255, 77, 94, ${flash * 0.25})`
        ctx.fillRect(0, 0, width, height)
      }

      if (intro > 0) {
        ctx.fillStyle = 'rgba(25,25,28,0.55)'
        ctx.fillRect(0, 0, width, height)
        ctx.fillStyle = accent
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.font = `700 ${Math.round(Math.max(28, Math.min(48, cell * 1.3)))}px ${MONO}`
        ctx.fillText(`Level ${level + 1}`, width / 2, height / 2)
      }

      // HUD: skor, combo i životi su uvek vidljivi na samom polju.
      const { score, combo: comboNow } = session.getState()
      const k = hudScale()
      const pad = 24 * k
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillStyle = 'rgba(223,225,229,0.9)'
      ctx.font = `700 ${Math.round(44 * k)}px ${MONO}`
      ctx.fillText(String(score), pad, 18 * k)
      if (comboNow > 1) {
        ctx.fillStyle = accent
        ctx.font = k < 1 ? `600 ${Math.round(13 * Math.max(0.85, k))}px ${MONO}` : FONT
        ctx.fillText(`Chain ${comboNow} · x${chainMultiplier(comboNow)}`, pad + 2, 68 * k)
      }
      ctx.textAlign = 'right'
      ctx.font = k < 1 ? `600 ${Math.round(13 * Math.max(0.85, k))}px ${MONO}` : FONT
      ctx.fillStyle = 'rgba(157,160,168,0.9)'
      ctx.fillText(`Level ${level + 1}`, width - pad, 22 * k)
      // Životi kao pikselizovana srca, isti oblik kao oznaka „−1“ pri udarcu.
      const px = (18 * k) / 7
      for (let i = 0; i < LIVES; i++) {
        ctx.save()
        ctx.translate(width - pad - 18 * k - i * 24 * k, 56 * k - 3 * px)
        ctx.scale(px, px)
        ctx.fillStyle = i < lives ? DANGER : 'rgba(111,115,122,0.35)'
        ctx.fill(heartPath)
        ctx.restore()
      }
      if (fright > 0 && intro <= 0) {
        ctx.fillStyle = FRIGHT_STROKE
        ctx.fillText(`429 Rate limit · ${fright.toFixed(1)} s`, width - pad, 70 * k)
      } else if (MODE_SCHEDULE[modeIndex].mode === 'scatter' && intro <= 0) {
        ctx.fillStyle = accent
        ctx.fillText('Agenti se povlače', width - pad, 70 * k)
      }
    }

    // Najave i oznake bez mesta idu uz ivicu table dalju od kursora (gornji dok stoji u sredini HUD-a).
    let dockCheck = 0
    function followDock(dt) {
      dockCheck -= dt
      if (dockCheck > 0) return
      dockCheck = 0.25
      const { dockEdge, setDockEdge } = session.getState()
      setDockEdge(edgeAwayFrom(canvas.getBoundingClientRect(), playerAt().y, dockEdge))
    }

    const loop = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      if (session.getState().status === 'running') {
        update(dt)
        followDock(dt)
      }
      draw()
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      detachSwipe()
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [session, product])

  return <canvas ref={canvasRef} className="block h-full w-full touch-none select-none" />
}
