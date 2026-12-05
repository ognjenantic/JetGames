import { COMBO_STEP } from './engine.js'

/*
 * Crtanje Shortcut Hero-a na canvas. Samo čita engine.view(), ne menja stanje igre.
 *
 * Staza je u pravoj perspektivi: pločica sa "još d" (0..1, deo puta do horizonta)
 * ima razmeru p = 1 / (1 + K·d), a ivice staze su prave linije ka nedogledu.
 * Zato pločice kreću sitne na horizontu i ubrzavaju dok prilaze liniji pogotka.
 *
 * Boje su iz gradijenta CLion logotipa (product.colors): from (zelena),
 * via (plava), to (roze).
 */

const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace'
const SANS = '"JetBrains Sans", Inter, system-ui, -apple-system, sans-serif'
const K = 2.2 // jačina perspektive
const P_FAR = 1 / (1 + K)
const P_MAX = 1.6
const BEAT = 0.5 // razmak poprečnih linija na stazi, u sekundama
const GLYPHS = ['{', '}', ';', '::', '#', '&', '*', '<>', '++', '->', '()']
const GRADE_TEXT = { perfect: 'PERFECT', great: 'GREAT', good: 'GOOD' }

function rgb(hex) {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}
function mix(a, b, t) {
  const [ar, ag, ab] = rgb(a)
  const [br, bg, bb] = rgb(b)
  const c = (x, y) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0')
  return `#${c(ar, br)}${c(ag, bg)}${c(ab, bb)}`
}
const alpha = (hex, a) => {
  const [r, g, b] = rgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, a))})`
}
const clamp01 = (x) => Math.min(1, Math.max(0, x))
const easeOutBack = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2

/** Čita tokene teme iz CSS-a, da canvas prati iste boje kao ostatak UI-ja. */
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
    danger: token('--color-danger', '#f75464'),
    accent: product?.colors.accent ?? fromCss('--accent', '#00d980'),
    from: product?.colors.from ?? fromCss('--accent-from', '#00d980'),
    via: product?.colors.via ?? fromCss('--accent-via', '#009ae5'),
    to: product?.colors.to ?? fromCss('--accent-to', '#ff2d90'),
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2))
}

export function createRenderer(canvas, theme, { reducedMotion = false } = {}) {
  const ctx = canvas.getContext('2d')
  const gradientAt = (t) => (t < 0.5 ? mix(theme.from, theme.via, t * 2) : mix(theme.via, theme.to, (t - 0.5) * 2))

  let width = 0
  let height = 0
  let dpr = 1
  // Geometrija staze (računa se u resize).
  let cx = 0
  let hitY = 0
  let horizonY = 0
  let vpY = 0
  let nearHalf = 0
  let unit = 1 // osnovna veličina tastera na liniji pogotka
  let stars = []
  let particles = []
  let rings = []
  let texts = []
  let flash = 0 // bljesak staze posle pogotka (0..1)
  let danger = 0 // crveni bljesak posle greške (0..1)
  let fever = 0 // glatko praćenje combo množioca

  /* ---------- perspektiva ---------- */

  const depthOf = (t, look) => t / look
  const scaleOf = (d) => Math.min(P_MAX, 1 / (1 + K * Math.max(d, -0.37)))
  const yOf = (p) => vpY + (hitY - vpY) * p
  const halfAt = (y) => (nearHalf * (y - vpY)) / (hitY - vpY)

  /* ---------- pozadina ---------- */

  function makeStars() {
    const count = Math.round((width * horizonY * 2.2) / 2600)
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * horizonY * 1.25,
      size: 0.6 + Math.random() * 1.2,
      phase: Math.random() * Math.PI * 2,
      color: Math.random() < 0.2 ? [theme.from, theme.via, theme.to][Math.floor(Math.random() * 3)] : theme.muted,
    }))
  }

  function drawBackground(elapsed) {
    ctx.fillStyle = theme.ink
    ctx.fillRect(0, 0, width, height)

    // Sjaj horizonta u bojama logotipa.
    const r = Math.max(width, height) * 0.7
    const glow = ctx.createRadialGradient(cx, horizonY, 0, cx, horizonY, r)
    glow.addColorStop(0, alpha(theme.via, 0.22 + fever * 0.1))
    glow.addColorStop(0.35, alpha(theme.to, 0.06))
    glow.addColorStop(1, alpha(theme.to, 0))
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, width, height)

    for (const s of stars) {
      ctx.globalAlpha = 0.35 + 0.35 * (reducedMotion ? 1 : Math.sin(elapsed * 1.8 + s.phase))
      ctx.fillStyle = s.color
      ctx.fillRect(s.x, s.y, s.size, s.size)
    }
    ctx.globalAlpha = 1

    // Pod u perspektivi (mreža) levo i desno od staze.
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, horizonY, width, height - horizonY)
    ctx.clip()
    ctx.strokeStyle = alpha(theme.via, 0.1)
    ctx.lineWidth = 1
    const spread = width * 1.6
    for (let i = -10; i <= 10; i++) {
      ctx.beginPath()
      ctx.moveTo(cx + (i * spread) / 10 * P_FAR, horizonY)
      ctx.lineTo(cx + (i * spread) / 10 * ((height - vpY) / (hitY - vpY)), height)
      ctx.stroke()
    }
    ctx.restore()

    // Magla na horizontu: meki prelaz, bez oštre ivice.
    const fogTop = horizonY - 40
    const fogBottom = horizonY + (hitY - horizonY) * 0.35
    const fog = ctx.createLinearGradient(0, fogTop, 0, fogBottom)
    fog.addColorStop(0, alpha(theme.ink, 0))
    fog.addColorStop(0.25, alpha(theme.ink, 0.85))
    fog.addColorStop(1, alpha(theme.ink, 0))
    ctx.fillStyle = fog
    ctx.fillRect(0, fogTop, width, fogBottom - fogTop)
  }

  /* ---------- staza ---------- */

  function highwayPath(top, bottom) {
    ctx.beginPath()
    ctx.moveTo(cx - halfAt(top), top)
    ctx.lineTo(cx + halfAt(top), top)
    ctx.lineTo(cx + halfAt(bottom), bottom)
    ctx.lineTo(cx - halfAt(bottom), bottom)
    ctx.closePath()
  }

  function drawHighway(view) {
    const top = horizonY
    const bottom = height

    // Površina staze.
    highwayPath(top, bottom)
    const surface = ctx.createLinearGradient(0, top, 0, bottom)
    surface.addColorStop(0, alpha(theme.panel, 0))
    surface.addColorStop(0.25, alpha(theme.panel, 0.75))
    surface.addColorStop(1, alpha(theme.panel, 0.95))
    ctx.fillStyle = surface
    ctx.fill()

    if (flash > 0 || danger > 0) {
      highwayPath(top, bottom)
      const tint = ctx.createLinearGradient(0, hitY, 0, top)
      const color = danger > flash ? theme.danger : theme.from
      const amount = Math.max(flash, danger)
      tint.addColorStop(0, alpha(color, 0.22 * amount))
      tint.addColorStop(1, alpha(color, 0))
      ctx.fillStyle = tint
      ctx.fill()
    }

    ctx.save()
    highwayPath(top, bottom)
    ctx.clip()

    // Poprečne linije "takta" teku ka igraču.
    const offset = view.elapsed % BEAT
    for (let k = 0; ; k++) {
      const t = k * BEAT - offset
      const d = depthOf(t, view.lookahead)
      if (d > 1.05) break
      if (d < -0.37) continue
      const p = scaleOf(d)
      const y = yOf(p)
      if (y > height) continue
      const strong = Math.round((view.elapsed + t) / BEAT) % 4 === 0
      ctx.strokeStyle = alpha(strong ? theme.via : theme.line, (strong ? 0.5 : 0.55) * clamp01((1 - d) * 1.5))
      ctx.lineWidth = Math.max(1, (strong ? 2 : 1) * p)
      ctx.beginPath()
      ctx.moveTo(cx - halfAt(y), y)
      ctx.lineTo(cx + halfAt(y), y)
      ctx.stroke()
    }

    // Uzdužne linije (tri trake).
    ctx.strokeStyle = alpha(theme.line, 0.6)
    ctx.lineWidth = 1
    for (const f of [-1 / 3, 1 / 3]) {
      ctx.beginPath()
      ctx.moveTo(cx + halfAt(top) * f, top)
      ctx.lineTo(cx + halfAt(bottom) * f, bottom)
      ctx.stroke()
    }
    ctx.restore()

    // Bočne ivice koje svetle u gradijentu; sa combo-om svetle jače.
    const glowAmount = 0.55 + fever * 0.45 + flash * 0.4
    for (const side of [-1, 1]) {
      const rail = ctx.createLinearGradient(0, bottom, 0, top)
      const base = danger > 0.05 ? mix(theme.from, theme.danger, danger) : theme.from
      rail.addColorStop(0, alpha(base, glowAmount))
      rail.addColorStop(0.45, alpha(theme.via, glowAmount * 0.9))
      rail.addColorStop(1, alpha(theme.to, 0))
      ctx.strokeStyle = rail
      ctx.shadowColor = side < 0 ? theme.from : theme.via
      ctx.shadowBlur = 10 + fever * 14
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(cx + side * halfAt(top), top)
      ctx.lineTo(cx + side * halfAt(bottom), bottom)
      ctx.stroke()
    }
    ctx.shadowBlur = 0

    // Impulsi koji jure po ivicama dok traje combo.
    if (fever > 0.05 && !reducedMotion) {
      for (let i = 0; i < 3; i++) {
        const t = ((view.elapsed * 0.9 + i / 3) % 1) * view.lookahead
        const p = scaleOf(depthOf(view.lookahead - t, view.lookahead))
        const y = yOf(p)
        for (const side of [-1, 1]) {
          const x = cx + side * halfAt(y)
          const g = ctx.createRadialGradient(x, y, 0, x, y, 14 * p)
          g.addColorStop(0, alpha('#ffffff', 0.8 * fever))
          g.addColorStop(1, alpha(theme.from, 0))
          ctx.fillStyle = g
          ctx.fillRect(x - 16 * p, y - 16 * p, 32 * p, 32 * p)
        }
      }
    }
  }

  function drawHitLine(view) {
    const half = halfAt(hitY) + 14
    const active = view.tiles.some((tile) => tile.inZone)
    const pulse = active ? 1 : 0.55
    const bar = ctx.createLinearGradient(cx - half, 0, cx + half, 0)
    bar.addColorStop(0, theme.from)
    bar.addColorStop(0.5, theme.via)
    bar.addColorStop(1, theme.to)

    // Široka meka traka zone pogotka.
    const zone = ctx.createLinearGradient(0, hitY - unit * 0.9, 0, hitY + unit * 0.9)
    zone.addColorStop(0, alpha(theme.via, 0))
    zone.addColorStop(0.5, alpha(theme.via, 0.1 * pulse + flash * 0.12))
    zone.addColorStop(1, alpha(theme.via, 0))
    ctx.fillStyle = zone
    ctx.fillRect(cx - half, hitY - unit * 0.9, half * 2, unit * 1.8)

    ctx.save()
    ctx.shadowColor = danger > flash ? theme.danger : theme.via
    ctx.shadowBlur = 18 + flash * 20
    ctx.globalAlpha = 0.65 + 0.35 * pulse
    ctx.fillStyle = danger > 0.3 ? theme.danger : bar
    ctx.fillRect(cx - half, hitY - 2, half * 2, 4)
    ctx.restore()

    // Uglaste "zagrade" na krajevima linije.
    ctx.strokeStyle = alpha(theme.fg, 0.7)
    ctx.lineWidth = 2
    for (const side of [-1, 1]) {
      const x = cx + side * (half + 6)
      ctx.beginPath()
      ctx.moveTo(x - side * 10, hitY - 14)
      ctx.lineTo(x, hitY - 14)
      ctx.lineTo(x, hitY + 14)
      ctx.lineTo(x - side * 10, hitY + 14)
      ctx.stroke()
    }

    // Napredak do sledećeg množioca: tačkice ispod linije.
    const filled = view.multiplier >= 3 ? COMBO_STEP : view.combo % COMBO_STEP
    // Desno od linije ako ima mesta, inače ispod nje.
    const gap = 14
    const meterWidth = COMBO_STEP * gap + 40
    const beside = cx + half + 36 + meterWidth < width
    const y = beside ? hitY : hitY + unit * 1.6
    const x0 = beside ? cx + half + 36 : cx - ((COMBO_STEP - 1) * gap) / 2
    for (let i = 0; i < COMBO_STEP; i++) {
      const on = i < filled
      ctx.fillStyle = on ? gradientAt(i / (COMBO_STEP - 1)) : alpha(theme.line, 0.9)
      ctx.beginPath()
      ctx.arc(x0 + i * gap, y, on ? 3.5 : 2.5, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.font = `700 13px ${MONO}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = view.multiplier > 1 ? theme.from : theme.muted
    ctx.fillText(`×${view.multiplier}`, x0 + COMBO_STEP * gap + 4, y)
  }

  /* ---------- pločice ---------- */

  function capWidths(keys, s) {
    ctx.font = `700 ${Math.round(unit * 0.4 * s)}px ${MONO}`
    return keys.map((key) => Math.max(unit * s, ctx.measureText(key).width + unit * 0.56 * s))
  }

  /** Jedan taster: "telo" ispod, lice gore, sjaj na vrhu. */
  function drawCap(x, y, w, h, key, look) {
    const depth = h * 0.14
    const r = h * 0.2
    roundRect(ctx, x, y + depth, w, h, r)
    ctx.fillStyle = look.side
    ctx.fill()

    if (look.glow) {
      ctx.shadowColor = look.glow
      ctx.shadowBlur = h * 0.5
    }
    roundRect(ctx, x, y, w, h, r)
    if (look.face === 'gradient') {
      const face = ctx.createLinearGradient(x, y, x + w, y + h)
      face.addColorStop(0, theme.from)
      face.addColorStop(1, theme.via)
      ctx.fillStyle = face
    } else {
      ctx.fillStyle = look.face
    }
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.lineWidth = Math.max(1, h * 0.03)
    ctx.strokeStyle = look.border
    ctx.stroke()

    const shine = ctx.createLinearGradient(0, y, 0, y + h)
    shine.addColorStop(0, 'rgba(255,255,255,0.16)')
    shine.addColorStop(0.5, 'rgba(255,255,255,0)')
    roundRect(ctx, x + 1, y + 1, w - 2, h - 2, r)
    ctx.fillStyle = shine
    ctx.fill()

    ctx.fillStyle = look.text
    ctx.fillText(key, x + w / 2, y + h / 2 + 1)
  }

  function tileLook(tile, near) {
    if (tile.state === 'missed') {
      return { face: mix(theme.panel, theme.danger, 0.25), side: mix(theme.ink, theme.danger, 0.3), border: theme.danger, text: theme.danger }
    }
    if (tile.state === 'hit' || tile.inZone) {
      return {
        face: tile.state === 'hit' ? '#ffffff' : 'gradient',
        side: mix(theme.via, '#000000', 0.5),
        border: mix(theme.from, '#ffffff', 0.4),
        text: theme.ink,
        glow: theme.from,
      }
    }
    // Što je bliže liniji, to je ivica više u boji proizvoda.
    return {
      face: mix(theme.raised, theme.via, 0.1 * near),
      side: mix(theme.ink, '#000000', 0.3),
      border: mix(theme.line, theme.from, near),
      text: theme.fg,
      glow: near > 0.6 ? alpha(theme.from, 0.5 * near) : null,
    }
  }

  function drawTile(tile, view) {
    let t = tile.t
    if (tile.state === 'hit') t = 0
    const d = depthOf(t, view.lookahead)
    if (d > 1.02) return
    let s = scaleOf(d)
    let y = yOf(s)
    let a = clamp01((1.02 - d) * 6) // izranja iz magle
    let x = cx

    if (tile.state === 'hit') {
      const k = clamp01(tile.age / 0.35)
      s *= 1 + (reducedMotion ? 0 : 0.35 * k)
      a = 1 - k
      y -= reducedMotion ? 0 : k * unit * 0.5
    } else if (tile.state === 'missed') {
      a = 1 - clamp01(tile.age / 0.6)
    }
    if (a <= 0) return
    if (tile.shake < 0.35 && !reducedMotion) {
      x += Math.sin(tile.shake * 60) * (1 - tile.shake / 0.35) * unit * 0.25 * s
    }

    const near = clamp01(1 - d / 0.45)
    const look = tileLook(tile, near)
    const h = unit * s
    const widths = capWidths(tile.keys, s)
    const gap = unit * 0.16 * s
    const total = widths.reduce((sum, w) => sum + w, 0) + gap * (widths.length - 1)
    const top = y - h * 0.6

    ctx.save()
    ctx.globalAlpha = a

    // Senka pločice na stazi.
    const shadow = ctx.createRadialGradient(x, y + h * 0.25, 0, x, y + h * 0.25, total * 0.7)
    shadow.addColorStop(0, alpha(tile.inZone ? theme.from : theme.via, 0.28))
    shadow.addColorStop(1, alpha(theme.via, 0))
    ctx.fillStyle = shadow
    ctx.beginPath()
    ctx.ellipse(x, y + h * 0.25, total * 0.7, h * 0.45, 0, 0, Math.PI * 2)
    ctx.fill()

    ctx.font = `700 ${Math.round(unit * 0.4 * s)}px ${MONO}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let kx = x - total / 2
    for (let i = 0; i < tile.keys.length; i++) {
      drawCap(kx, top, widths[i], h, tile.keys[i], look)
      kx += widths[i] + gap
    }

    // Naziv akcije ispod tastera, sa tamnom podlogom radi čitljivosti.
    if (s > 0.38) {
      const size = Math.round(unit * 0.3 * s)
      ctx.font = `600 ${size}px ${SANS}`
      const label = tile.action
      const lw = ctx.measureText(label).width + size * 1.2
      const ly = top + h + h * 0.14 + size * 1.05
      ctx.globalAlpha = a * clamp01((s - 0.38) * 5)
      roundRect(ctx, x - lw / 2, ly - size * 0.8, lw, size * 1.6, size * 0.8)
      ctx.fillStyle = alpha(theme.ink, 0.75)
      ctx.fill()
      ctx.fillStyle = tile.state === 'missed' ? theme.danger : tile.inZone || tile.state === 'hit' ? theme.from : theme.fg
      ctx.fillText(label, x, ly + 1)
    }
    ctx.restore()
  }

  /* ---------- efekti ---------- */

  function drawEffects(dt) {
    rings = rings.filter((r) => (r.age += dt) < r.life)
    for (const r of rings) {
      const t = r.age / r.life
      ctx.globalAlpha = (1 - t) * 0.9
      ctx.strokeStyle = r.color
      ctx.lineWidth = 3 * (1 - t) + 1
      ctx.beginPath()
      const rx = r.radius * (0.3 + 0.7 * Math.sqrt(t))
      ctx.ellipse(r.x, r.y, rx, rx * 0.28, 0, 0, Math.PI * 2)
      ctx.stroke()
    }

    particles = particles.filter((p) => (p.age += dt) < p.life)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const p of particles) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= 0.95
      p.vy = p.vy * 0.95 + 420 * dt
      ctx.globalAlpha = 1 - p.age / p.life
      ctx.fillStyle = p.color
      if (p.glyph) {
        ctx.font = `700 ${p.size}px ${MONO}`
        ctx.fillText(p.glyph, p.x, p.y)
      } else {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
      }
    }

    texts = texts.filter((f) => (f.age += dt) < 0.8)
    for (const f of texts) {
      const t = f.age / 0.8
      const pop = reducedMotion ? 1 : easeOutBack(clamp01(t / 0.25))
      ctx.globalAlpha = 1 - clamp01((t - 0.55) / 0.45)
      ctx.font = `800 ${Math.round(f.size * pop)}px ${SANS}`
      const y = f.y - (reducedMotion ? 0 : t * 24)
      if (f.gradient) {
        const w = ctx.measureText(f.text).width
        const g = ctx.createLinearGradient(f.x - w / 2, 0, f.x + w / 2, 0)
        g.addColorStop(0, theme.from)
        g.addColorStop(0.5, theme.via)
        g.addColorStop(1, theme.to)
        ctx.fillStyle = g
      } else {
        ctx.fillStyle = f.color
      }
      ctx.shadowColor = f.gradient ? theme.via : f.color
      ctx.shadowBlur = 16
      ctx.fillText(f.text, f.x, y)
      ctx.shadowBlur = 0
    }
    ctx.globalAlpha = 1
  }

  function drawVignette() {
    const g = ctx.createRadialGradient(cx, height * 0.55, Math.min(width, height) * 0.35, cx, height * 0.55, Math.max(width, height) * 0.8)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, `rgba(0,0,0,${0.45})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, width, height)
    if (danger > 0) {
      const d = ctx.createRadialGradient(cx, height / 2, Math.min(width, height) * 0.3, cx, height / 2, Math.max(width, height) * 0.75)
      d.addColorStop(0, alpha(theme.danger, 0))
      d.addColorStop(1, alpha(theme.danger, 0.3 * danger))
      ctx.fillStyle = d
      ctx.fillRect(0, 0, width, height)
    }
  }

  return {
    resize(w, h) {
      width = w
      height = h
      dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      cx = w / 2
      hitY = h * 0.76
      horizonY = h * 0.1
      vpY = horizonY - ((hitY - horizonY) * P_FAR) / (1 - P_FAR)
      nearHalf = Math.min(w * 0.4, 380)
      unit = Math.max(44, Math.min(68, h * 0.1, w * 0.07))
      makeStars()
    },

    /** Pogodak: prsten na stazi, čestice C++ sintakse i ocena. */
    hit(grade) {
      flash = 1
      const perfect = grade === 'perfect'
      texts.push({ x: cx, y: hitY - unit * 1.9, text: GRADE_TEXT[grade], size: perfect ? 34 : 28, gradient: perfect, color: theme.from, age: 0 })
      if (reducedMotion) return
      rings.push({ x: cx, y: hitY, radius: nearHalf * (perfect ? 1.05 : 0.8), life: 0.45, age: 0, color: theme.from })
      if (perfect) rings.push({ x: cx, y: hitY, radius: nearHalf * 0.6, life: 0.35, age: 0, color: theme.to })
      const count = perfect ? 22 : 14
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2
        const speed = 200 + Math.random() * 320
        const glyph = Math.random() < 0.55
        particles.push({
          x: cx + (Math.random() - 0.5) * nearHalf * 0.6,
          y: hitY - unit * 0.4,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: glyph ? 13 + Math.random() * 8 : 3 + Math.random() * 3,
          life: 0.55 + Math.random() * 0.45,
          age: 0,
          color: Math.random() < 0.15 ? '#ffffff' : gradientAt(Math.random()),
          glyph: glyph ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)] : null,
        })
      }
    },

    /** Promašaj ili pogrešna prečica: crveni bljesak staze. */
    fail(text) {
      danger = 1
      if (text) texts.push({ x: cx, y: hitY - unit * 1.9, text, size: 24, color: theme.danger, age: 0 })
    },

    /** Tačna prečica, ali prerano: samo kratka oznaka, bez kazne. */
    early() {
      texts.push({ x: cx, y: hitY - unit * 1.9, text: 'PRERANO', size: 22, color: theme.muted, age: 0 })
    },

    draw(view, dt) {
      if (width <= 0 || height <= 0) return
      flash = Math.max(0, flash - dt * 3)
      danger = Math.max(0, danger - dt * 2.5)
      const target = clamp01((view.multiplier - 1) / 2)
      fever += (target - fever) * Math.min(1, dt * 4)

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawBackground(view.elapsed)
      drawHighway(view)
      drawHitLine(view)
      // Dalje pločice se crtaju prve, da bliže budu preko njih.
      const tiles = [...view.tiles].sort((a, b) => b.t - a.t)
      for (const tile of tiles) drawTile(tile, view)
      drawEffects(dt)
      drawVignette()
    },
  }
}
