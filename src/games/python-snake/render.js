import { COLS, ROWS } from './engine.js'

/*
 * Crtanje Python Snake-a na canvas. Samo čita engine.view(), ne menja stanje igre.
 *
 * Zmija je u bojama Python logotipa: plava glava prelazi u žuti rep, sa
 * ljuspicama, svetlom linijom duž leđa i belim očima. Paketi su kutije
 * u boji paketa sa kratkom oznakom (np, pd, dj...), a konflikti su
 * zatamnjene kutije sa crvenom ivicom i znakom upozorenja.
 */

// Boje Python logotipa (python.org), nisu boje JetBrains proizvoda.
const PY_BLUE = '#3776ab'
const PY_BLUE_DARK = '#255480'
const PY_YELLOW = '#ffd43b'
const PY_YELLOW_DARK = '#c9a227'

const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace'

function rgb(hex) {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}
function mix(a, b, t) {
  const [ar, ag, ab] = rgb(a)
  const [br, bg, bb] = rgb(b)
  const c = (x, y) => Math.round(x + (y - x) * t)
  return `rgb(${c(ar, br)}, ${c(ag, bg)}, ${c(ab, bb)})`
}
function mixHex(a, b, t) {
  const [ar, ag, ab] = rgb(a)
  const [br, bg, bb] = rgb(b)
  const c = (x, y) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0')
  return `#${c(ar, br)}${c(ag, bg)}${c(ab, bb)}`
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const easeOutBack = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2

const SAMPLE = 0.1 // razmak uzoraka duž tela, u poljima
const CORNER = 0.5 // poluprečnik zaobljenja krivine, u poljima

/*
 * Putanja tela kroz mrežu: glava (između vrata i novog polja), centri polja tela,
 * pa rep (između starog i novog mesta). Krivine su zaobljene kvadratnom Bezier krivom.
 * at(u) vraća tačku (u koordinatama polja) na udaljenosti u od glave, merenoj po mreži,
 * pa je deo tela i uvek na u = i, bez obzira na krivine.
 */
function snakePath({ body, from, t }) {
  const n = body.length
  const lerp = (a, b) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  const raw = [lerp(from[0] ?? body[0], body[0]), ...body.slice(1)]
  if (n > 1) raw.push(lerp(from[n - 1] ?? body[n - 1], body[n - 1]))

  const pts = []
  for (const p of raw) {
    const q = pts.at(-1)
    if (!q || Math.hypot(p.x - q.x, p.y - q.y) > 1e-4) pts.push(p)
  }
  const m = pts.length
  if (m === 1) return { length: 0, at: () => pts[0] }

  const cum = [0]
  const dirs = []
  for (let i = 0; i < m - 1; i++) {
    const dx = pts[i + 1].x - pts[i].x
    const dy = pts[i + 1].y - pts[i].y
    const len = Math.hypot(dx, dy)
    dirs.push({ x: dx / len, y: dy / len })
    cum.push(cum[i] + len)
  }
  // Krak krivine ka glavi (rIn) i ka repu (rOut); kraj tela ga ograničava.
  const rIn = []
  const rOut = []
  for (let k = 1; k < m - 1; k++) {
    const straight = Math.abs(dirs[k - 1].x * dirs[k].x + dirs[k - 1].y * dirs[k].y) > 0.999
    rIn[k] = straight ? 0 : Math.min(CORNER, (cum[k] - cum[k - 1]) * (k === 1 ? 1 : 0.5))
    rOut[k] = straight ? 0 : Math.min(CORNER, (cum[k + 1] - cum[k]) * (k + 1 === m - 1 ? 1 : 0.5))
  }
  const length = cum[m - 1]

  function corner(k, u) {
    const a = rIn[k]
    const b = rOut[k]
    const s = (u - (cum[k] - a)) / (a + b)
    const v = pts[k]
    const d0 = dirs[k - 1]
    const d1 = dirs[k]
    const w0 = (1 - s) ** 2
    const w1 = 2 * (1 - s) * s
    const w2 = s * s
    return {
      x: w0 * (v.x - d0.x * a) + w1 * v.x + w2 * (v.x + d1.x * b),
      y: w0 * (v.y - d0.y * a) + w1 * v.y + w2 * (v.y + d1.y * b),
    }
  }

  function at(u) {
    u = Math.min(length, Math.max(0, u))
    let j = 0
    while (j < m - 2 && u > cum[j + 1]) j++
    if (j + 1 < m - 1 && rIn[j + 1] > 0 && u > cum[j + 1] - rIn[j + 1]) return corner(j + 1, u)
    if (j > 0 && rOut[j] > 0 && u < cum[j] + rOut[j]) return corner(j, u)
    const s = u - cum[j]
    return { x: pts[j].x + dirs[j].x * s, y: pts[j].y + dirs[j].y * s }
  }

  return { length, at }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/** Čita tokene teme iz CSS-a, da canvas prati iste boje kao ostatak UI-ja. */
export function readTheme(element) {
  const root = getComputedStyle(document.documentElement)
  const own = getComputedStyle(element)
  const token = (name, fallback) => root.getPropertyValue(name).trim() || fallback
  return {
    ink: token('--color-ink', '#19191c'),
    raised: token('--color-raised', '#2b2d30'),
    line: token('--color-line', '#393b40'),
    fg: token('--color-fg', '#dfe1e5'),
    muted: token('--color-fg-muted', '#9da0a8'),
    danger: token('--color-danger', '#f75464'),
    accent: own.getPropertyValue('--accent').trim() || '#00d886',
  }
}

export function createRenderer(canvas, theme, { reducedMotion = false, cols = COLS, rows = ROWS } = {}) {
  const ctx = canvas.getContext('2d')
  let particles = []
  let shake = 0
  let layout = { cell: 0, ox: 0, oy: 0, width: 0, height: 0 }

  function resize(width, height) {
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const pad = 28 // mesto za nazive paketa iznad gornjeg reda
    // Na uskoj tabli manje margine: svaki piksel ide na polja.
    const margin = width < 480 ? 12 : 32
    const cell = Math.floor(Math.min((width - margin) / cols, (height - pad - 16) / rows))
    layout = {
      cell,
      width,
      height,
      ox: Math.round((width - cell * cols) / 2),
      oy: Math.round(pad + (height - pad - cell * rows) / 2),
    }
  }

  const center = (cell) => ({
    x: layout.ox + (cell.x + 0.5) * layout.cell,
    y: layout.oy + (cell.y + 0.5) * layout.cell,
  })

  /** Rasprskavanje čestica; bez boje koristi se `danger`. */
  function burst(cell, color, count = 16) {
    if (reducedMotion) return
    color ??= theme.danger
    const { x, y } = center(cell)
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4
      const speed = layout.cell * (2 + Math.random() * 3)
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.5 + Math.random() * 0.3,
        age: 0,
        size: layout.cell * (0.06 + Math.random() * 0.06),
        color,
      })
    }
  }

  function drawBoard() {
    const { cell, ox, oy } = layout
    const w = cell * cols
    const h = cell * rows
    ctx.fillStyle = theme.ink
    roundRect(ctx, ox - 6, oy - 6, w + 12, h + 12, 14)
    ctx.fill()
    ctx.strokeStyle = theme.line
    ctx.lineWidth = 1
    ctx.stroke()

    // Tačkasta mreža, kao "editor" pozadina.
    ctx.fillStyle = theme.line
    for (let x = 1; x < cols; x++) {
      for (let y = 1; y < rows; y++) {
        ctx.fillRect(ox + x * cell - 1, oy + y * cell - 1, 2, 2)
      }
    }
  }

  function drawPackageBox(item, elapsed) {
    const { cell } = layout
    const conflict = item.kind === 'conflict'
    const age = elapsed - item.born
    let scale = reducedMotion ? 1 : easeOutBack(Math.min(1, age / 0.35))
    let alpha = 1
    if (conflict) {
      const left = item.expires - elapsed
      if (left < 0.6) {
        alpha = Math.max(0, left / 0.6)
        scale *= 0.8 + 0.2 * alpha
      }
    }
    const bob = reducedMotion ? 0 : Math.sin(elapsed * 3 + item.id) * cell * 0.04
    const { x, y } = center(item)
    const size = cell * 0.84 * scale
    if (size <= 0) return

    const base = conflict ? mixHex(item.pkg.color, theme.raised, 0.65) : item.pkg.color
    const top = y - size / 2 + bob
    const left = x - size / 2
    const lid = size * 0.26

    ctx.save()
    ctx.globalAlpha = alpha

    // Senka i glow u boji paketa.
    ctx.shadowColor = conflict ? theme.danger : item.pkg.color
    ctx.shadowBlur = cell * (conflict ? 0.35 : 0.45)
    roundRect(ctx, left, top, size, size, size * 0.18)
    const body = ctx.createLinearGradient(0, top, 0, top + size)
    body.addColorStop(0, mix(base, '#ffffff', 0.12))
    body.addColorStop(1, mix(base, '#000000', 0.3))
    ctx.fillStyle = body
    ctx.fill()
    ctx.shadowBlur = 0

    // Poklopac kutije sa trakom.
    ctx.save()
    ctx.clip()
    ctx.fillStyle = mix(base, '#ffffff', 0.32)
    ctx.fillRect(left, top, size, lid)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)'
    ctx.fillRect(left, top + lid, size, Math.max(1, size * 0.04))
    ctx.fillStyle = mix(base, '#000000', 0.25)
    ctx.fillRect(x - size * 0.09, top, size * 0.18, lid)
    ctx.restore()

    if (conflict) {
      ctx.strokeStyle = theme.danger
      ctx.lineWidth = 2
      roundRect(ctx, left, top, size, size, size * 0.18)
      ctx.stroke()
    }

    // Kratka oznaka paketa na prednjoj strani.
    const glyph = item.pkg.glyph
    ctx.fillStyle = conflict ? theme.fg : '#ffffff'
    ctx.font = `700 ${Math.round(size * (glyph.length > 2 ? 0.27 : 0.34))}px ${MONO}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
    ctx.shadowBlur = 3
    ctx.fillText(glyph, x, top + lid + (size - lid) / 2 + 1)
    ctx.shadowBlur = 0

    // Konflikt: crveni znak upozorenja u uglu.
    if (conflict) {
      const r = size * 0.2
      const bx = left + size - r * 0.4
      const by = top + r * 0.4
      ctx.fillStyle = theme.danger
      ctx.beginPath()
      ctx.arc(bx, by, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = theme.ink
      ctx.font = `800 ${Math.round(r * 1.5)}px ${MONO}`
      ctx.fillText('!', bx, by + 1)
    }

    // Naziv iznad kutije.
    const label = conflict ? `${item.pkg.id}${item.pkg.conflict}` : item.pkg.id
    ctx.font = `600 ${Math.max(11, Math.round(cell * 0.24))}px ${MONO}`
    ctx.fillStyle = conflict ? theme.danger : theme.muted
    ctx.globalAlpha = alpha * (conflict ? 0.95 : 0.8)
    ctx.fillText(label, x, top - cell * 0.16)

    ctx.restore()
  }

  function drawSnake(view) {
    const { cell } = layout
    const { body, dir, elapsed, dead } = view
    const n = body.length
    const path = snakePath(view)
    const length = path.length
    const width = cell * 0.66
    // Boja i debljina zavise od udaljenosti od glave (u poljima), pa šare putuju sa telom.
    const along = (u) => (n <= 1 ? 0 : u / (n - 1))
    const colorAt = (u) => {
      const s = smoothstep(0.42, 0.58, along(u))
      return { fill: mix(PY_BLUE, PY_YELLOW, s), dark: mix(PY_BLUE_DARK, PY_YELLOW_DARK, s) }
    }
    const widthAt = (u) =>
      width * (1 - 0.25 * smoothstep(0.5, 1, along(u))) * (0.5 + 0.5 * smoothstep(length, length - 1.4, u))

    // Gusti uzorci duž putanje; između njih kratke duži, pa nema vidljivih spojeva.
    const samples = []
    for (let u = 0; u < length; u += SAMPLE) samples.push(u)
    samples.push(length)
    const points = samples.map((u) => ({ u, ...center(path.at(u)) }))

    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    const trace = (dx, dy) => {
      ctx.beginPath()
      points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x + dx, p.y + dy) : ctx.lineTo(p.x + dx, p.y + dy)))
    }

    // Senka ispod tela.
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)'
    ctx.lineWidth = width + 4
    trace(0, 3)
    ctx.stroke()

    // Obris pa telo, od repa ka glavi, da prelaz boja i debljine bude gladak.
    for (const pass of ['dark', 'fill']) {
      for (let i = points.length - 1; i > 0; i--) {
        const a = points[i]
        const b = points[i - 1]
        const mid = (a.u + b.u) / 2
        ctx.strokeStyle = colorAt(mid)[pass]
        ctx.lineWidth = widthAt(mid) + (pass === 'dark' ? 3 : 0)
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
    }

    // Ljuspice: male romboidne šare, po jedna na sredini svakog dela tela.
    for (let i = 1; i < n; i++) {
      const u = i - 0.5
      if (u > length - 0.4) break
      const p = center(path.at(u - 0.05))
      const q = center(path.at(u + 0.05))
      const angle = Math.atan2(p.y - q.y, p.x - q.x)
      const s = widthAt(u) * 0.2
      ctx.save()
      ctx.translate((p.x + q.x) / 2, (p.y + q.y) / 2)
      ctx.rotate(angle)
      ctx.fillStyle = colorAt(u).dark
      ctx.globalAlpha = 0.55
      ctx.beginPath()
      ctx.moveTo(-s, 0)
      ctx.lineTo(0, -s * 0.8)
      ctx.lineTo(s, 0)
      ctx.lineTo(0, s * 0.8)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    // Svetla linija duž leđa (oblina).
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'
    ctx.lineWidth = width * 0.22
    trace(0, -width * 0.14)
    ctx.stroke()

    // Glava.
    // Pravac glave se čita malo iza nje, pa se na krivini okreće postepeno, a ne skokom.
    const head = points[0]
    const neck = center(path.at(Math.min(length, 0.35)))
    let angle = Math.atan2(head.y - neck.y, head.x - neck.x)
    if (Math.hypot(head.x - neck.x, head.y - neck.y) < 0.5) angle = Math.atan2(dir.y, dir.x)

    ctx.translate(head.x, head.y)
    ctx.rotate(angle)
    const hw = width * 0.62

    // Jezik: povremeno izleti napred.
    const flick = !dead && !reducedMotion && elapsed % 1.6 < 0.22
    if (flick) {
      ctx.strokeStyle = theme.danger
      ctx.lineWidth = Math.max(1.5, cell * 0.04)
      ctx.beginPath()
      ctx.moveTo(hw * 0.9, 0)
      ctx.lineTo(hw * 1.55, 0)
      ctx.lineTo(hw * 1.8, -hw * 0.18)
      ctx.moveTo(hw * 1.55, 0)
      ctx.lineTo(hw * 1.8, hw * 0.18)
      ctx.stroke()
    }

    ctx.fillStyle = PY_BLUE_DARK
    ctx.beginPath()
    ctx.ellipse(0, 0, hw * 1.12 + 1.5, hw + 1.5, 0, 0, Math.PI * 2)
    ctx.fill()
    const headFill = ctx.createRadialGradient(-hw * 0.2, -hw * 0.3, hw * 0.1, 0, 0, hw * 1.2)
    headFill.addColorStop(0, '#4b8bbe')
    headFill.addColorStop(1, PY_BLUE)
    ctx.fillStyle = headFill
    ctx.beginPath()
    ctx.ellipse(0, 0, hw * 1.12, hw, 0, 0, Math.PI * 2)
    ctx.fill()

    // Oči: bele kao na Python logotipu; posle sudara postaju "x".
    for (const side of [-1, 1]) {
      const ex = hw * 0.38
      const ey = side * hw * 0.48
      const er = hw * 0.3
      if (dead) {
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = Math.max(1.5, er * 0.45)
        ctx.beginPath()
        ctx.moveTo(ex - er * 0.7, ey - er * 0.7)
        ctx.lineTo(ex + er * 0.7, ey + er * 0.7)
        ctx.moveTo(ex + er * 0.7, ey - er * 0.7)
        ctx.lineTo(ex - er * 0.7, ey + er * 0.7)
        ctx.stroke()
      } else {
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.arc(ex, ey, er, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#1e1f22'
        ctx.beginPath()
        ctx.arc(ex + er * 0.3, ey, er * 0.5, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    ctx.restore()
  }

  function drawParticles(dt) {
    particles = particles.filter((p) => (p.age += dt) < p.life)
    for (const p of particles) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= 0.9
      p.vy *= 0.9
      ctx.globalAlpha = 1 - p.age / p.life
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  /** Centar polja table u koordinatama prozora, za iskakuće oznake GameShell-a. */
  function clientPoint(cell) {
    const rect = canvas.getBoundingClientRect()
    const point = center(cell)
    return { x: rect.left + point.x, y: rect.top + point.y }
  }

  return {
    clientPoint,
    resize,
    burst,
    /** Kratko podrhtavanje table (konflikt, sudar). */
    shake(amount) {
      if (!reducedMotion) shake = Math.max(shake, amount)
    },
    draw(view, dt) {
      if (layout.cell <= 0) return
      ctx.clearRect(0, 0, layout.width, layout.height)
      ctx.save()
      if (shake > 0) {
        ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake)
        shake = Math.max(0, shake - dt * 40)
      }
      drawBoard()
      for (const item of view.items) drawPackageBox(item, view.elapsed)
      drawSnake(view)
      drawParticles(dt)
      ctx.restore()
    },
  }
}
