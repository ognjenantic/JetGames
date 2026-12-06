import { BASE_Y, BLOCK_H, CENTER, PAGE_BLOCKS, RANGE, START_W, WORLD_H, WORLD_W } from './engine.js'
import { hex } from './terms.js'

/*
 * Crtanje Malloc Tower-a na canvas. Samo čita engine.view(), ne menja stanje igre.
 *
 * Izgled je kao memorijska mapa procesa u debuggeru: levo lenjir sa adresama
 * (Memory View), u sredini toranj blokova na heap-u iznad .bss/.data/.text
 * segmenata, preko tornja trake stranica od 4 KiB, desno tabela stranica
 * (VPN → PFN), a na vrhu ekrana stack koji raste naniže. Svaki blok ima
 * ćelije od 16 B, poziv alokacije i veličinu. Boje blokova idu kroz gradijent
 * CLion logotipa (product.colors) kako toranj raste.
 */

const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace'
const RULER_X = 136 // desna ivica lenjira sa adresama
const TABLE_X = 902 // leva ivica tabele stranica
// Uska tabla (telefon uspravno): viši blokovi i kadar koji obuhvata samo hod centra bloka (na krajevima
// hoda pola bloka izađe iz kadra), pa je sve krupnije. Hod je i malo duži nego na desktopu (260 > 256 B),
// da blok već na početku može da promaši toranj (SIGSEGV); klizanje je malo sporije, jer je kadar uži.
const COMPACT = { range: 260, speedScale: 0.9, blockH: 44 }
const COMPACT_W = 2 * COMPACT.range + 20
// Niska tabla (telefon položeno): kadar sme da odseče vrh sveta do ove visine, umesto da sve smanji.
const MIN_VIEW_H = 360
const MAX_CROP_SCALE = 0.9 // ... ali samo dok je skala ispod ovoga (desktop ostaje ceo svet)
// Oznake pored tornja: najmanje ovoliko mesta (px) između tornja i ivice kadra, inače idu u dok.
const SIDE_MIN = 180
const SIDE_GAP = 16 // razmak oznake od tornja (jedinice sveta)
const GRAVITY = 1500
const CELL = 16 // bajtova po ćeliji bloka
const HEX = '0123456789abcdef'

function rgb(hex6) {
  const value = parseInt(hex6.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}
function mix(a, b, t) {
  const [ar, ag, ab] = rgb(a)
  const [br, bg, bb] = rgb(b)
  const c = (x, y) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0')
  return `#${c(ar, br)}${c(ag, bg)}${c(ab, bb)}`
}
const alpha = (hex6, a) => {
  const [r, g, b] = rgb(hex6)
  return `rgba(${r}, ${g}, ${b}, ${a})`
}
const clamp01 = (x) => Math.min(1, Math.max(0, x))
const randomByte = () => HEX[Math.floor(Math.random() * 16)] + HEX[Math.floor(Math.random() * 16)]

/** Čita tokene teme iz CSS-a, da canvas prati iste boje kao ostatak UI-ja. */
/** Raspored partije po obliku table na početku (engine i renderer ga dele do kraja partije). */
export function layoutFor(width, height) {
  const compact = width > 0 && width < height * 1.2
  return compact ? { compact, ...COMPACT } : { compact, range: RANGE, speedScale: 1, blockH: BLOCK_H }
}

export function readTheme(element, product) {
  const root = getComputedStyle(document.documentElement)
  const own = getComputedStyle(element)
  const token = (name, fallback) => root.getPropertyValue(name).trim() || fallback
  const fromCss = (name, fallback) => own.getPropertyValue(name).trim() || fallback
  return {
    ink: token('--color-ink', '#19191c'),
    panel: token('--color-panel', '#1e1f22'),
    raised: token('--color-raised', '#2b2d30'),
    line: token('--color-line', '#393b40'),
    fg: token('--color-fg', '#dfe1e5'),
    muted: token('--color-fg-muted', '#9da0a8'),
    unused: token('--color-fg-unused', '#6f737a'),
    danger: token('--color-danger', '#f75464'),
    accent: product?.colors.accent ?? fromCss('--accent', '#00d980'),
    from: product?.colors.from ?? fromCss('--accent-from', '#00d980'),
    via: product?.colors.via ?? fromCss('--accent-via', '#009ae5'),
    to: product?.colors.to ?? fromCss('--accent-to', '#ff2d90'),
  }
}

export function createRenderer(canvas, theme, { reducedMotion = false, layout = layoutFor(0, 0) } = {}) {
  const ctx = canvas.getContext('2d')
  const BH = layout.blockH
  const compact = layout.compact
  const kadarW = compact ? COMPACT_W : WORLD_W

  let width = 0
  let height = 0
  let dpr = 1
  let scale = 1
  let ox = 0
  let oy = 0
  // Vrh vidljivog sveta: 0 na širokoj tabli, negativno kada je tabla viša od sveta (telefon uspravno);
  // tada se iznad heap-a vidi više adresnog prostora, a stack i dalje stoji uz gornju ivicu.
  let top = 0
  // Slova u svetu ne idu ispod ~0.95 svoje veličine na ekranu kada je skala mala (telefon).
  let fs = 1
  let cam = 0 // koliko je scena spuštena da bi vrh tornja ostao na ekranu
  let shake = 0
  let flash = 0 // crveni bljesak (segfault)
  let pieces = []
  let particles = []
  let outlines = []
  let settles = new Map() // n bloka -> preostalo vreme bljeska posle spuštanja
  let death = null
  let hexRows = []

  /** Boja bloka po visini: ide napred-nazad kroz gradijent logotipa. */
  const gradientAt = (t) => (t < 0.5 ? mix(theme.from, theme.via, t * 2) : mix(theme.via, theme.to, (t - 0.5) * 2))
  const colorFor = (n) => {
    const t = (n * 0.07) % 2
    return gradientAt(t > 1 ? 2 - t : t)
  }
  const font = (size, weight = 400) => `${weight} ${(size * fs).toFixed(1)}px ${MONO}`
  // Leva ivica kadra u koordinatama sveta (na uskoj tabli levi deo sveta je van kadra).
  const kadarLeft = () => Math.max(0, -ox / scale)
  const rowOf = (y) => Math.round((BASE_Y - y) / BH) - 1

  function makeHex() {
    hexRows = Array.from({ length: 48 }, () => Array.from({ length: 8 }, randomByte).join(' '))
  }

  /* ---------- pozadina ---------- */

  function drawBackground(elapsed) {
    ctx.fillStyle = theme.ink
    ctx.fillRect(0, 0, width, height)

    const glows = [
      [0.15, 0.1, theme.from, 0.08],
      [0.88, 0.25, theme.via, 0.08],
      [0.5, 1.05, theme.to, 0.07],
    ]
    for (const [gx, gy, color, a] of glows) {
      const r = Math.max(width, height) * 0.55
      const g = ctx.createRadialGradient(gx * width, gy * height, 0, gx * width, gy * height, r)
      g.addColorStop(0, alpha(color, a))
      g.addColorStop(1, alpha(color, 0))
      ctx.fillStyle = g
      ctx.fillRect(0, 0, width, height)
    }

    // Hex dump u pozadini, kao sirovi bajtovi u Memory View-u; klizi sporije od tornja (paralaksa).
    const line = 18
    const fontSize = 11
    ctx.font = `${fontSize}px ${MONO}`
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    const shift = (cam * scale * 0.35) % line
    const startRow = Math.floor((cam * scale * 0.35) / line)
    const cols = Math.ceil(width / 230)
    for (let r = -1; r < height / line + 1; r++) {
      const y = r * line + shift
      for (let c = 0; c < cols; c++) {
        const text = hexRows[(((startRow - r + c * 7) % hexRows.length) + hexRows.length) % hexRows.length]
        const twinkle = reducedMotion ? 0 : Math.sin(elapsed * 0.8 + r * 1.7 + c * 2.3) * 0.015
        ctx.globalAlpha = 0.045 + twinkle
        ctx.fillStyle = theme.muted
        ctx.fillText(text, c * 230 + 12, y)
      }
    }
    ctx.globalAlpha = 1
  }

  /* ---------- memorijska mapa ---------- */

  /** Stack na vrhu adresnog prostora: fiksna traka koja "raste naniže". */
  function drawStack(elapsed) {
    const h = 26
    ctx.save()
    ctx.fillStyle = alpha(theme.raised, 0.85)
    ctx.fillRect(0, 0, WORLD_W, h)
    ctx.beginPath()
    ctx.rect(0, 0, WORLD_W, h)
    ctx.clip()
    ctx.strokeStyle = alpha(theme.to, 0.14)
    ctx.lineWidth = 1
    const offset = reducedMotion ? 0 : (elapsed * 8) % 12
    for (let x = -h; x < WORLD_W + h; x += 12) {
      ctx.beginPath()
      ctx.moveTo(x + offset, h)
      ctx.lineTo(x + offset + h, 0)
      ctx.stroke()
    }
    ctx.restore()
    ctx.fillStyle = alpha(theme.to, 0.5)
    ctx.fillRect(0, h, WORLD_W, 1)

    ctx.font = font(11, 600)
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillStyle = theme.fg
    const left = kadarLeft()
    ctx.fillText('▼ stack', left + 14, h / 2)
    ctx.fillStyle = theme.muted
    ctx.fillText("0x7ffc'd3a0'0000", left + 26 + ctx.measureText('▼ stack').width, h / 2)
    ctx.textAlign = 'center'
    ctx.fillStyle = theme.unused
    ctx.fillText('· · ·  unmapped  · · ·', CENTER, h + 14)
  }

  function drawPages(view) {
    const pageH = PAGE_BLOCKS * BH
    ctx.font = font(10)
    ctx.textBaseline = 'alphabetic'
    for (let p = 0; p <= view.page; p++) {
      const bottom = BASE_Y - p * pageH
      const topY = bottom - pageH
      if (topY + cam > WORLD_H || bottom + cam < top) continue
      if (p % 2 === 1) {
        ctx.fillStyle = alpha(theme.via, 0.025)
        ctx.fillRect(RULER_X + 4, topY, TABLE_X - RULER_X - 14, pageH)
      }
      ctx.fillStyle = theme.unused
      ctx.textAlign = 'left'
      ctx.fillText(`page ${(view.pages[p]?.vpn ?? 0).toString(16)} · 4 KiB`, Math.max(RULER_X, kadarLeft()) + 10, bottom - 6)
      if (p === 0) continue
      ctx.save()
      ctx.strokeStyle = alpha(theme.via, 0.35)
      ctx.setLineDash([6, 6])
      ctx.beginPath()
      ctx.moveTo(RULER_X + 4, bottom + 0.5)
      ctx.lineTo(TABLE_X - 10, bottom + 0.5)
      ctx.stroke()
      ctx.restore()
    }
  }

  /** .bss, .data i .text ispod heap-a: heap počinje odmah iznad .bss-a (brk). */
  function drawSegments() {
    const segments = [
      ['.bss', 'neinicijalizovano', mix(theme.raised, theme.via, 0.18)],
      ['.data', 'globalne', mix(theme.raised, theme.via, 0.1)],
      ['.text', 'kod', mix(theme.raised, theme.ink, 0.2)],
    ]
    const w = START_W + 120
    const x = CENTER - w / 2
    ctx.textBaseline = 'middle'
    segments.forEach(([name, note, fill], i) => {
      const y = BASE_Y + i * 30
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.roundRect(x, y + 1, w, 28, 4)
      ctx.fill()
      ctx.strokeStyle = alpha(theme.line, 0.9)
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.font = font(12, 600)
      ctx.textAlign = 'left'
      ctx.fillStyle = theme.fg
      ctx.fillText(name, x + 12, y + 15)
      ctx.font = font(11)
      ctx.fillStyle = theme.muted
      ctx.textAlign = 'right'
      ctx.fillText(note, x + w - 12, y + 15)
    })
    ctx.font = font(10)
    ctx.textAlign = 'center'
    ctx.fillStyle = theme.unused
    ctx.fillText("0x0000'0040'0000", CENTER, BASE_Y + 104)
    ctx.textAlign = 'left'
    ctx.fillStyle = theme.muted
    ctx.fillText('heap ▲', x + w + 12, BASE_Y - 8)
  }

  /** Lenjir sa adresama kao u Memory View-u; adresa vrha je u boji proizvoda. */
  function drawRuler(view) {
    ctx.fillStyle = alpha(theme.line, 0.8)
    ctx.fillRect(RULER_X, top - cam, 1, WORLD_H - top)
    ctx.font = font(11)
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'right'
    const last = view.tower.length - 1
    view.tower.forEach((b, i) => {
      const y = b.y + BH / 2
      if (y + cam < top + 30 || y + cam > WORLD_H) return
      ctx.fillStyle = i === last ? theme.accent : theme.unused
      ctx.fillText(hex(b.addr, 8), RULER_X - 10, y)
    })
    if (view.current) {
      ctx.fillStyle = theme.fg
      ctx.fillText(`▸ ${hex(view.current.addr, 8)}`, RULER_X - 10, view.current.y + BH / 2)
    }
  }

  /** brk: granica heap-a se penje sa vrhom tornja. */
  function drawBrk(view) {
    const top = view.tower.at(-1) ?? { ...view.base, y: BASE_Y - BH }
    const y = top.y
    ctx.fillStyle = alpha(theme.accent, 0.7)
    ctx.fillRect(top.x + top.w + 6, y, 10, 1)
    ctx.font = font(10)
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillStyle = alpha(theme.accent, 0.85)
    ctx.fillText('◂ brk', top.x + top.w + 20, y)
  }

  /* ---------- blokovi ---------- */

  function drawBlock(b, color, { glow = 0, ghost = 1, label = true, dashed = false, settle = 0 } = {}) {
    const { x, y, w } = b
    const h = BH - 2
    ctx.save()
    ctx.globalAlpha = ghost
    if (glow > 0) {
      ctx.shadowColor = alpha(color, 0.8)
      ctx.shadowBlur = 18 * glow * scale * dpr
    }
    const body = ctx.createLinearGradient(0, y, 0, y + h)
    body.addColorStop(0, mix(color, theme.ink, 0.45))
    body.addColorStop(1, mix(color, theme.ink, 0.7))
    ctx.fillStyle = dashed ? alpha(mix(color, theme.ink, 0.6), 0.6) : body
    ctx.beginPath()
    ctx.roundRect(x, y + 1, w, h, Math.min(4, w / 2))
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.strokeStyle = color
    ctx.lineWidth = 1.2
    if (dashed) ctx.setLineDash([5, 4])
    ctx.stroke()
    ctx.setLineDash([])

    // Ćelije od 16 B i svetla gornja ivica: blok je red memorije.
    ctx.save()
    ctx.beginPath()
    ctx.rect(x + 1, y + 2, w - 2, h - 2)
    ctx.clip()
    ctx.fillStyle = alpha('#ffffff', 0.07)
    for (let cx = x + CELL; cx < x + w - 1; cx += CELL) ctx.fillRect(cx, y + 3, 1, h - 4)
    ctx.fillStyle = alpha(color, 0.9)
    ctx.fillRect(x + 1, y + 2, w - 2, 2)
    if (settle > 0) {
      ctx.fillStyle = alpha('#ffffff', settle * 0.5)
      ctx.fillRect(x, y, w, h + 2)
    }

    if (label && b.call) {
      ctx.textBaseline = 'middle'
      ctx.font = font(12, 600)
      const size = `${Math.round(w)} B`
      const callW = ctx.measureText(b.call).width
      ctx.font = font(11)
      const sizeW = ctx.measureText(size).width
      ctx.font = font(12, 600)
      if (callW + sizeW + 36 < w) {
        ctx.textAlign = 'left'
        ctx.fillStyle = theme.fg
        ctx.fillText(b.call, x + 10, y + h / 2 + 2)
        ctx.font = font(11)
        ctx.textAlign = 'right'
        ctx.fillStyle = mix(color, '#ffffff', 0.35)
        ctx.fillText(size, x + w - 10, y + h / 2 + 2)
      } else if (sizeW + 12 < w) {
        ctx.font = font(11)
        ctx.textAlign = 'center'
        ctx.fillStyle = theme.fg
        ctx.fillText(size, x + w / 2, y + h / 2 + 2)
      }
    }
    ctx.restore()
    ctx.restore()
  }

  function drawTower(view, dt) {
    for (const [n, t] of settles) {
      const left = t - dt * 3.5
      if (left <= 0) settles.delete(n)
      else settles.set(n, left)
    }
    for (const b of view.tower) {
      if (b.y + cam > WORLD_H || b.y + BH + cam < top) continue
      drawBlock(b, colorFor(b.n), { settle: settles.get(b.n) ?? 0 })
    }
  }

  function drawCurrent(view) {
    const cur = view.current
    if (!cur) return
    const top = cur.top
    const aligned = Math.abs(cur.x - top.x) <= view.tolerance
    const color = colorFor(view.level)

    // Vodilice poravnanja: ivice bloka ispod, zasvetle kad je blok poravnat.
    ctx.save()
    ctx.setLineDash([4, 5])
    ctx.strokeStyle = aligned ? alpha(theme.accent, 0.9) : alpha(theme.muted, 0.22)
    ctx.lineWidth = aligned ? 1.5 : 1
    const fromY = (top.y ?? BASE_Y - BH) + 1
    for (const gx of [top.x, top.x + top.w]) {
      ctx.beginPath()
      ctx.moveTo(gx, fromY)
      ctx.lineTo(gx, cur.y - 18)
      ctx.stroke()
    }
    ctx.restore()

    // Senka (projekcija) na vrhu tornja: gde bi blok legao.
    const left = Math.max(cur.x, top.x)
    const right = Math.min(cur.x + cur.w, top.x + top.w)
    if (right > left) {
      ctx.fillStyle = alpha(color, aligned ? 0.4 : 0.18)
      ctx.fillRect(left, cur.y + BH - 2, right - left, 2)
    }

    const appear = reducedMotion ? 1 : clamp01(cur.age / 0.18)
    if (cur.swap) {
      // Stranica je na disku: blok je samo obris koji treperi dok ne bude swapped in.
      const pulse = reducedMotion ? 0.55 : 0.3 + 0.45 * (0.5 + 0.5 * Math.sin(view.elapsed * 9))
      drawBlock({ ...cur, call: 'swapped out · 2x' }, color, { dashed: true, ghost: pulse * appear, glow: 0.4 })
    } else {
      drawBlock(cur, color, { glow: aligned ? 1 : 0.55, ghost: appear })
    }
  }

  /** Page fault: dok se nova stranica mapira, umesto bloka stoji obris i poruka. */
  function drawStall(view) {
    if (view.stall <= 0) return
    const top = view.tower.at(-1) ?? view.base
    const y = BASE_Y - (view.level + 1) * BH
    const blink = reducedMotion ? 1 : 0.5 + 0.5 * Math.sin(view.elapsed * 16)
    ctx.save()
    ctx.setLineDash([5, 5])
    ctx.strokeStyle = alpha(theme.danger, 0.4 + 0.4 * blink)
    ctx.lineWidth = 1.2
    ctx.strokeRect(CENTER - top.w / 2, y + 1, top.w, BH - 2)
    ctx.restore()
    ctx.font = font(12, 600)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = theme.fg
    ctx.fillText(`page fault · mapping ${view.nextVpn.toString(16)}`, CENTER, y + BH / 2)
    ctx.font = font(10)
    ctx.fillStyle = theme.muted
    ctx.fillText('TLB miss → page table walk', CENTER, y - 10)
  }

  /** Tabela stranica desno: VPN → PFN, popunjenost i present bit. */
  function drawPageTable(view) {
    const x = TABLE_X
    const w = WORLD_W - x - 8
    const rowH = 30
    const y0 = 46
    // Na niskoj tabli (vrh sveta odsečen) tabela ima manje redova, da ne ode ispod kadra.
    const fit = Math.floor((WORLD_H - Math.max(0, top) - y0 - 42 - 12) / rowH)
    const rows = view.pages.slice(-Math.max(1, Math.min(12, fit))).reverse()
    ctx.fillStyle = alpha(theme.panel, 0.8)
    ctx.beginPath()
    ctx.roundRect(x, y0, w, 42 + rows.length * rowH, 6)
    ctx.fill()
    ctx.strokeStyle = alpha(theme.line, 0.9)
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.font = font(11, 600)
    ctx.fillStyle = theme.fg
    ctx.fillText('Page table', x + 10, y0 + 14)
    ctx.font = font(10)
    ctx.fillStyle = theme.unused
    ctx.fillText('VPN    PFN', x + 10, y0 + 30)

    rows.forEach((p, i) => {
      const index = view.pages.length - 1 - i
      const current = index === view.page
      const y = y0 + 42 + i * rowH
      const fill = current ? (view.level % PAGE_BLOCKS) / PAGE_BLOCKS : 1
      const faulting = current && view.stall > 0
      ctx.font = font(11)
      ctx.fillStyle = current ? theme.fg : theme.muted
      ctx.fillText(p.vpn.toString(16), x + 10, y + 8)
      ctx.fillStyle = faulting ? theme.danger : current ? theme.unused : theme.accent
      ctx.fillText(faulting ? 'fault' : current ? '···' : p.pfn.toString(16).padStart(3, '0'), x + 66, y + 8)
      ctx.fillStyle = alpha(theme.line, 0.9)
      ctx.fillRect(x + 10, y + 19, w - 20, 3)
      ctx.fillStyle = current ? alpha(theme.accent, 0.8) : alpha(theme.via, 0.6)
      ctx.fillRect(x + 10, y + 19, (w - 20) * fill, 3)
    })
  }

  /* ---------- efekti ---------- */

  function drawEffects(dt) {
    pieces = pieces.filter((p) => (p.age += dt) < 2.4 && p.y + cam < WORLD_H + 80)
    for (const p of pieces) {
      p.vy += GRAVITY * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.vr * dt
      ctx.save()
      ctx.translate(p.x + p.w / 2, p.y + BH / 2)
      ctx.rotate(p.rot)
      ctx.globalAlpha = clamp01(1.6 - p.age)
      ctx.fillStyle = mix(p.color, theme.ink, 0.55)
      ctx.beginPath()
      ctx.roundRect(-p.w / 2, -BH / 2 + 1, p.w, BH - 2, Math.min(4, p.w / 2))
      ctx.fill()
      ctx.strokeStyle = theme.danger
      ctx.lineWidth = 1.5
      ctx.stroke()
      if (p.w > 36) {
        ctx.font = font(11, 600)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = theme.danger
        ctx.fillText(`${Math.round(p.w)} B`, 0, 1)
      }
      ctx.restore()
    }

    outlines = outlines.filter((o) => (o.age += dt) < o.life)
    for (const o of outlines) {
      const t = o.age / o.life
      const grow = 4 + t * o.spread
      ctx.globalAlpha = (1 - t) * 0.9
      ctx.strokeStyle = o.color
      ctx.lineWidth = 2 * (1 - t) + 0.5
      ctx.beginPath()
      ctx.roundRect(o.x - grow, o.y - grow, o.w + grow * 2, o.h + grow * 2, 6 + grow / 2)
      ctx.stroke()
    }

    particles = particles.filter((p) => (p.age += dt) < p.life)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const p of particles) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= 0.95
      p.vy = p.vy * 0.95 + 300 * dt
      ctx.globalAlpha = 1 - p.age / p.life
      ctx.fillStyle = p.color
      ctx.font = `700 ${p.size}px ${MONO}`
      ctx.fillText(p.glyph, p.x, p.y)
    }

    ctx.globalAlpha = 1
  }

  function burst(x, y, colors, count = 14, power = 1) {
    if (reducedMotion) return
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.6
      const speed = (90 + Math.random() * 200) * power
      particles.push({
        x: x + (Math.random() - 0.5) * 30,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 10 + Math.random() * 5,
        life: 0.55 + Math.random() * 0.4,
        age: 0,
        color: Math.random() < 0.25 ? '#ffffff' : colors[i % colors.length],
        glyph: Math.random() < 0.5 ? randomByte() : Math.random() < 0.5 ? '0' : '1',
      })
    }
  }

  /** Segfault: sve se zamrzne, ekran je crven, a preko tornja ide SIGSEGV. */
  function drawDeath(dt) {
    if (!death) return
    death.age += dt
    const t = clamp01(death.age / 0.3)
    ctx.fillStyle = alpha('#000000', 0.45 * t)
    ctx.fillRect(0, top, WORLD_W, WORLD_H - top)
    const mid = (top + WORLD_H) / 2
    const jitter = reducedMotion || death.age > 0.5 ? 0 : (Math.random() - 0.5) * 8
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.globalAlpha = t
    ctx.font = font(64, 800)
    ctx.fillStyle = theme.danger
    ctx.shadowColor = theme.danger
    ctx.shadowBlur = 24 * scale * dpr
    ctx.fillText('SIGSEGV', CENTER + jitter, mid - 24)
    ctx.shadowBlur = 0
    ctx.font = font(16, 600)
    ctx.fillStyle = theme.fg
    ctx.fillText('Segmentation fault (core dumped)', CENTER, mid + 22)
    ctx.font = font(12)
    ctx.fillStyle = theme.muted
    ctx.fillText(`invalid write at ${hex(death.addr)}`, CENTER, mid + 48)
    ctx.globalAlpha = 1
  }

  function drawFlash(dt) {
    if (flash <= 0) return
    flash = Math.max(0, flash - dt * 1.6)
    const g = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.3,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.75,
    )
    g.addColorStop(0, alpha(theme.danger, 0))
    g.addColorStop(1, alpha(theme.danger, 0.5 * flash))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, width, height)
  }

  /* ---------- kamera ---------- */

  /** Kamera prati vrh: blok koji se spušta je uvek na ~40% visine kadra. */
  function camTarget(level) {
    const dropY = top + (236 / WORLD_H) * (WORLD_H - top)
    // Na uskoj tabli na početku segmenti ispod heap-a (do adrese ispod njih) završavaju na ~72% visine kadra.
    const floor = compact ? top + 0.72 * (WORLD_H - top) - (BASE_Y + 104) : 0
    return Math.max(floor, dropY - BASE_Y + (level + 1) * BH)
  }

  /* ---------- javni API ---------- */

  return {
    resize(w, h) {
      width = w
      height = h
      dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      // Uska tabla: kadar se suzi na heap (COMPACT_W), a višak visine ide iznad sveta.
      // Niska tabla: kadar odseče vrh sveta (do MIN_VIEW_H), da toranj ne bude sitan.
      const byHeight = Math.max(h / WORLD_H, Math.min(h / MIN_VIEW_H, MAX_CROP_SCALE))
      scale = Math.min(w / kadarW, byHeight)
      fs = Math.min(1.45, Math.max(1, 0.95 / scale))
      ox = (w - WORLD_W * scale) / 2
      oy = h - WORLD_H * scale
      top = -oy / scale
      if (hexRows.length === 0) makeHex()
    },

    /**
     * Mesto oznake pored tornja (koordinate prozora), ispod vrha, gde se ništa ne kreće: ivica oznake
     * je uz toranj (`anchor`: 'left' = oznaka ide desno od tačke), a vrh oznake ispod gornjeg bloka.
     * Kamera se računa za novi vrh (gde će toranj biti kad se smiri). Strana je `prefer` ako između
     * tornja i ivice kadra (lenjir, tabela stranica) ima SIDE_MIN px, inače druga; strane iz `taken`
     * su zauzete. Na uskoj tabli bez mesta vraća null (oznaka ide u dok iznad igre), a na široj
     * tabli bira stranu sa više mesta, jer je dok tamo u visini bloka koji klizi.
     */
    sideSpot(view, prefer, taken = new Set()) {
      if (!view.tower.length) return null
      const near = view.tower.slice(-4)
      const kadarRight = Math.min(WORLD_W, (width - ox) / scale)
      const options = [prefer, prefer === 'right' ? 'left' : 'right']
        .filter((side) => !taken.has(side))
        .map((side) => {
          const edge =
            side === 'right'
              ? Math.max(...near.map((b) => b.x + b.w)) + SIDE_GAP
              : Math.min(...near.map((b) => b.x)) - SIDE_GAP
          const room =
            side === 'right'
              ? (compact ? kadarRight : Math.min(kadarRight, TABLE_X)) - edge
              : edge - (compact ? kadarLeft() : Math.max(kadarLeft(), RULER_X))
          return { side, edge, room: room * scale }
        })
      let pick = options.find((o) => o.room >= SIDE_MIN)
      if (!pick && !compact) pick = options.reduce((best, o) => (!best || o.room > best.room ? o : best), null)
      if (!pick) return null
      const rect = canvas.getBoundingClientRect()
      const y = view.tower.at(-1).y + BH + 4 + camTarget(view.level)
      return {
        side: pick.side,
        at: { x: rect.left + ox + pick.edge * scale, y: rect.top + oy + y * scale },
        anchor: pick.side === 'right' ? 'left' : 'right',
      }
    },

    /** Poravnat blok: bljesak, obris koji se širi i bajtovi koji prsnu. */
    perfect(event) {
      const n = rowOf(event.y)
      settles.set(n, 1)
      const color = colorFor(n)
      outlines.push({ x: event.cx - event.w / 2, y: event.y + 1, w: event.w, h: BH - 2, age: 0, life: 0.5, spread: 26, color: '#ffffff' })
      outlines.push({ x: event.cx - event.w / 2, y: event.y + 1, w: event.w, h: BH - 2, age: 0, life: 0.7, spread: 44, color })
      burst(event.cx, event.y, [color, theme.from, theme.via], event.swap ? 22 : 12)
    },

    /** Odsečen deo pada i okreće se, u crvenom obrisu sa brojem izgubljenih bajtova. */
    cut(event) {
      const { piece, side } = event
      const n = rowOf(piece.y)
      pieces.push({
        ...piece,
        color: colorFor(n),
        vx: (side === 'right' ? 1 : -1) * (40 + Math.random() * 60),
        vy: -60,
        rot: 0,
        vr: (side === 'right' ? 1 : -1) * (1.5 + Math.random() * 2),
        age: 0,
      })
      settles.set(n, 0.5)
      burst(side === 'right' ? piece.x : piece.x + piece.w, piece.y + BH / 2, [theme.danger, colorFor(n)], 8, 0.7)
    },

    realloc(event) {
      outlines.push({ x: event.cx - event.w / 2, y: event.y + 1, w: event.w, h: BH - 2, age: 0, life: 0.6, spread: 18, color: theme.accent })
    },

    page(event) {
      const pageTop = event.y
      outlines.push({ x: RULER_X + 6, y: pageTop, w: TABLE_X - RULER_X - 18, h: PAGE_BLOCKS * BH, age: 0, life: 0.8, spread: 10, color: theme.via })
    },

    segfault(event) {
      pieces.push({
        x: event.x,
        y: event.y,
        w: event.w,
        color: colorFor(rowOf(event.y)),
        vx: (event.side === 'right' ? 1 : -1) * 120,
        vy: -80,
        rot: 0,
        vr: (event.side === 'right' ? 1 : -1) * 3,
        age: 0,
      })
      burst(event.x + event.w / 2, event.y, [theme.danger, '#ffffff'], 26, 1.3)
      death = { age: 0, addr: event.addr }
      flash = 1
      shake = reducedMotion ? 0 : 18
    },

    shake(amount) {
      if (!reducedMotion) shake = Math.max(shake, amount)
    },

    draw(view, dt) {
      if (width <= 0 || height <= 0) return
      const target = camTarget(view.level)
      cam = reducedMotion ? target : cam + (target - cam) * Math.min(1, dt * 5)

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawBackground(view.elapsed)

      let sx = 0
      let sy = 0
      if (shake > 0) {
        sx = (Math.random() - 0.5) * shake
        sy = (Math.random() - 0.5) * shake
        shake = Math.max(0, shake - dt * 40)
      }
      const k = dpr * scale
      ctx.setTransform(k, 0, 0, k, dpr * (ox + sx), dpr * (oy + sy))
      ctx.save()
      ctx.beginPath()
      ctx.rect(-ox / scale, top, WORLD_W + (2 * ox) / scale, WORLD_H - top)
      ctx.clip()

      ctx.save()
      ctx.translate(0, cam)
      drawPages(view)
      drawSegments()
      drawRuler(view)
      drawTower(view, dt)
      drawBrk(view)
      drawStall(view)
      drawCurrent(view)
      drawEffects(dt)
      ctx.restore()

      ctx.save()
      ctx.translate(0, top)
      drawStack(view.elapsed)
      if (!compact) drawPageTable(view)
      ctx.restore()
      drawDeath(dt)
      ctx.restore()

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawFlash(dt)
    },
  }
}
