import { useEffect, useRef } from 'react'
import { sfx } from '../../audio/sfx.js'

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
let maze = MAZES[0]
const ROWS = MAZES[0].length
const COLS = MAZES[0][0].length

const PLAYER_START = { x: 11, y: 9 }
// `release`: posle koliko sekundi agent krene; `chase`: koliko često bira najkraći put do igrača (ostalo nasumično).
const AGENTS = [
  { name: 'Codex', logo: 'codex', color: '#e6e8ec', home: { x: 1, y: 1 }, release: 3, chase: 0.55 },
  { name: 'Gemini', logo: 'gemini', color: '#6ea8ff', home: { x: 21, y: 1 }, release: 6, chase: 0.45 },
  { name: 'Copilot', logo: 'copilot', color: '#b388ff', home: { x: 1, y: 11 }, release: 15, chase: 0.5 },
  { name: 'Claude', logo: 'claude', color: '#ff9b6b', home: { x: 21, y: 11 }, release: 25, chase: 0.5 },
  { name: 'Junie', logo: 'junie', color: '#ff4fa3', home: { x: 11, y: 3 }, release: 35, chase: 0.6 },
]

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
const HIT_PENALTY = -75
const LEVEL_BONUS = 250
const INTRO_TIME = 1.6 // s
const HUD_HEIGHT = 84 // na punoj veličini; manja tabla dobija manji HUD (hudScale)
const LATE_TURN = 0.3 // skretanje pritisnuto do ovoliko polja posle raskršća važi za to raskršće
const FONT = '600 13px "JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace'
const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace'
const DANGER = '#ff4d5e'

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

    const stats = { tasks: 0, hits: 0, levels: 0 }
    let tasks // Set "x,y" preostalih zadataka
    let player
    let agents
    let lives = LIVES
    let level = 0
    let intro = INTRO_TIME // pauza sa nazivom nivoa pre početka
    let combo = 0
    let invulnerable = 0
    let flash = 0
    let dist = distanceMap(PLAYER_START.x, PLAYER_START.y)
    let distKey = ''
    let last = performance.now()
    let frame

    const fillTasks = () => {
      tasks = new Set()
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          if (maze[y][x] === '.' && !(x === PLAYER_START.x && y === PLAYER_START.y)) tasks.add(`${x},${y}`)
        }
      }
    }

    const resetPositions = () => {
      player = makeEntity(PLAYER_START)
      want = { dx: 0, dy: 0 }
      agents = AGENTS.map((a) => ({ ...a, ...makeEntity(nearestOpen(a.home)), wait: a.release }))
      distKey = ''
    }

    const setCombo = (value) => {
      combo = value
      session.getState().setCombo(value)
    }

    const images = {}
    for (const a of AGENTS) {
      const img = new Image()
      img.src = logoUrl(a.logo)
      images[a.logo] = img
    }

    maze = MAZES[0]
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
        return
      }
      const speed = Math.min(AGENT_SPEED + level * AGENT_SPEED_PER_LEVEL, MAX_AGENT_SPEED)
      if (a.dx === 0 && a.dy === 0) chooseDir(a)
      a.prog += speed * dt
      while (a.prog >= 1) {
        a.tx += a.dx
        a.ty += a.dy
        a.prog -= 1
        chooseDir(a)
      }
    }

    const chooseDir = (a) => {
      const options = DIRS.filter((d) => open(a, d) && !(d.dx === -a.dx && d.dy === -a.dy && (a.dx || a.dy)))
      const pool = options.length ? options : DIRS.filter((d) => open(a, d))
      let choice
      if (Math.random() < a.chase) {
        choice = pool.reduce((best, d) =>
          dist[a.ty + d.dy][a.tx + d.dx] < dist[a.ty + best.dy][a.tx + best.dx] ? d : best,
        )
      } else {
        choice = pool[Math.floor(Math.random() * pool.length)]
      }
      a.dx = choice.dx
      a.dy = choice.dy
    }

    const onHit = () => {
      stats.hits++
      lives--
      setCombo(0)
      flash = 1
      sfx.play('miss')
      session.getState().addScore(HIT_PENALTY, String(HIT_PENALTY))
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

      movePlayer(dt)

      // Mapa rastojanja od igrača se osvežava kada igrač pređe na novo polje.
      const p = posOf(player)
      const key = `${Math.round(p.x)},${Math.round(p.y)}`
      if (key !== distKey) {
        distKey = key
        dist = distanceMap(Math.round(p.x), Math.round(p.y))
      }

      // Skupljanje zadatka kada je igrač blizu sredine polja.
      const cx = Math.round(p.x)
      const cy = Math.round(p.y)
      if (Math.hypot(p.x - cx, p.y - cy) < 0.4 && tasks.delete(`${cx},${cy}`)) {
        stats.tasks++
        setCombo(combo + 1)
        const points = 10 * (1 + Math.floor(combo / 10))
        session.getState().addScore(points, combo % 5 === 0 ? `+${points}` : null)
        sfx.play('tick')
        session.getState().setSummary({ ...stats })
        if (tasks.size === 0) {
          // Sledeći nivo: novi lavirint (posle poslednjeg kreće ispočetka, ali agenti ostaju brži).
          level++
          stats.levels = level
          session.getState().addScore(LEVEL_BONUS, `+${LEVEL_BONUS}`)
          session.getState().setSummary({ ...stats })
          sfx.play('win')
          maze = MAZES[level % MAZES.length]
          fillTasks()
          resetPositions()
          intro = INTRO_TIME
          return
        }
      }

      for (const a of agents) moveAgent(a, dt)

      if (invulnerable === 0) {
        for (const a of agents) {
          if (a.wait > 0) continue
          const ap = posOf(a)
          if (Math.hypot(ap.x - p.x, ap.y - p.y) < HIT_RADIUS) {
            onHit()
            return
          }
        }
      }
    }

    const hudScale = () => Math.max(0.6, Math.min(1, width / 960, height / 640))

    const layout = () => {
      const hud = HUD_HEIGHT * hudScale()
      const cell = Math.floor(Math.min((width - 24) / COLS, (height - hud - 12) / ROWS))
      return { cell, ox: (width - cell * COLS) / 2, oy: hud + (height - hud - cell * ROWS) / 2 }
    }

    const drawAgent = (a, cell, ox, oy) => {
      const { x, y } = posOf(a)
      const cx = ox + (x + 0.5) * cell
      const cy = oy + (y + 0.5) * cell
      const r = cell * 0.38
      ctx.save()
      ctx.globalAlpha = a.wait > 0 ? 0.35 : 1
      // Tamna pločica sa svetlećim okvirom u boji agenta; unutra je zvanični logo.
      ctx.shadowColor = a.color
      ctx.shadowBlur = 16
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

    const draw = () => {
      ctx.clearRect(0, 0, width, height)
      const { cell, ox, oy } = layout()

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

      for (const a of agents) drawAgent(a, cell, ox, oy)
      drawPlayer(cell, ox, oy)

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
        ctx.fillText(`Combo x${comboNow}`, pad + 2, 68 * k)
      }
      ctx.textAlign = 'right'
      ctx.font = k < 1 ? `600 ${Math.round(13 * Math.max(0.85, k))}px ${MONO}` : FONT
      ctx.fillStyle = 'rgba(157,160,168,0.9)'
      ctx.fillText(`Level ${level + 1}`, width - pad, 22 * k)
      for (let i = 0; i < LIVES; i++) {
        ctx.fillStyle = i < lives ? DANGER : 'rgba(111,115,122,0.35)'
        ctx.beginPath()
        ctx.arc(width - pad - 8 * k - i * 24 * k, 56 * k, 8 * k, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    const loop = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      if (session.getState().status === 'running') update(dt)
      draw()
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [session, product])

  return <canvas ref={canvasRef} className="block h-full w-full" />
}
