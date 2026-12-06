import { BUNKER, INTRO, PICKUP, PLAYER_PX, POWERS, PX, UFO_PX, WAVE_PAUSE, createWorld } from './engine.js'
import { SPRITES } from './sprites.js'

/*
 * Crtanje Garbage Collector-a na canvas. Samo čita engine.view(), ne menja stanje igre.
 *
 * Svet (iz createWorld: 960x600, a na uspravnoj tabli uži i viši) se skalira i centrira u canvas; zvezde i pozadina
 * pokrivaju ceo canvas. Sprajtovi se jednom "ispeku" (pikseli + glow) u
 * pomoćne canvas-e za trenutnu veličinu, pa se po frejmu samo kopiraju.
 *
 * Boje protivnika su iz gradijenta IntelliJ IDEA logotipa (product.colors):
 * chip = from (narandžasta), cup = via (roze), dimm = to (plava).
 */

const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace'
const GOLD = '#e8b64c' // zlatni kontakti RAM modula (nije boja proizvoda)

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
  return `rgba(${r}, ${g}, ${b}, ${a})`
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
    accent: product?.colors.accent ?? fromCss('--accent', '#fe2857'),
    from: product?.colors.from ?? fromCss('--accent-from', '#fc801d'),
    via: product?.colors.via ?? fromCss('--accent-via', '#fe2857'),
    to: product?.colors.to ?? fromCss('--accent-to', '#007eff'),
  }
}

export function createRenderer(canvas, theme, { reducedMotion = false, world = createWorld(960, 600) } = {}) {
  const { width: WORLD_W, height: WORLD_H, playerY: PLAYER_Y, groundY: GROUND_Y, oomY: OOM_Y } = world
  // Najava događaja je pravljena za širinu 960; u užem svetu se smanjuje da stane.
  const bannerScale = Math.min(1, WORLD_W / 640)
  const ctx = canvas.getContext('2d')
  const KIND_COLOR = {
    chip: theme.from,
    cup: theme.via,
    dimm: mix(theme.to, '#ffffff', 0.18),
  }
  const POWER_COLOR = {
    rapid: theme.to,
    spread: theme.from,
    pierce: theme.via,
    freeze: mix(theme.to, '#ffffff', 0.55),
    shield: mix(theme.from, '#ffffff', 0.45),
    fullgc: '#ffffff',
    life: mix(theme.danger, '#ffffff', 0.2),
  }
  const gradientAt = (t) => (t < 0.5 ? mix(theme.from, theme.via, t * 2) : mix(theme.via, theme.to, (t - 0.5) * 2))

  let width = 0
  let height = 0
  let dpr = 1
  let scale = 1
  let ox = 0
  let oy = 0
  let stars = []
  let particles = []
  let rings = []
  let texts = []
  let shake = 0
  let hitFlash = 0
  let banner = null
  const cache = new Map()

  /* ---------- sprajtovi ---------- */

  function paletteFor(name, variant) {
    const white = '#ffffff'
    if (variant === 'flash') return (ch) => (ch === '.' ? null : white)
    if (name === 'player' || name === 'ufo') {
      return (ch, c, r, cols, rows) => {
        if (ch === 'k') return '#000000'
        if (ch === 'w' || ch === 'a') return white
        if (ch === 'b') return mix(theme.via, '#000000', 0.45)
        // Dijagonalni gradijent kao na logotipu: narandžasta dole levo, plava gore desno.
        return gradientAt(clamp01(0.75 * (c / (cols - 1)) + 0.25 * (1 - r / (rows - 1))))
      }
    }
    let main = variant === 'gold' ? GOLD : KIND_COLOR[name]
    if (variant === 'hurt') main = mix(main, theme.ink, 0.4)
    const dark = mix(main, '#000000', 0.45)
    const body = mix(main, '#000000', 0.62) // crno kućište čipova na RAM modulu
    const steam = mix(main, '#ffffff', 0.65)
    const drip = mix(main, '#ffffff', 0.45)
    return (ch) => {
      if (ch === '#') return main
      if (ch === 'd') return dark
      if (ch === 'k') return body
      if (ch === 'o') return white
      if (ch === 'p') return theme.ink
      if (ch === 's') return steam
      if (ch === 'l') return drip
      if (ch === 'g') return GOLD
      return null
    }
  }

  function bake(name, frame, variant, px) {
    const rows = SPRITES[name].frames[frame]
    const nc = rows[0].length
    const nr = rows.length
    const k = scale * dpr
    const p = px * k
    const glow = (name === 'player' ? 9 : 7) * k
    const pad = Math.ceil(glow * 1.6)
    const color = paletteFor(name, variant)

    const base = document.createElement('canvas')
    base.width = Math.ceil(nc * p)
    base.height = Math.ceil(nr * p)
    const g = base.getContext('2d')
    const gap = p > 3 ? p * 0.12 : 0
    for (let r = 0; r < nr; r++) {
      for (let c = 0; c < nc; c++) {
        const fill = color(rows[r][c], c, r, nc, nr)
        if (!fill) continue
        g.fillStyle = fill
        g.fillRect(c * p + gap / 2, r * p + gap / 2, p - gap, p - gap)
        // Svetla ivica na vrhu piksela: blagi "LED" reljef.
        g.fillStyle = 'rgba(255, 255, 255, 0.14)'
        g.fillRect(c * p + gap / 2, r * p + gap / 2, p - gap, Math.max(1, p * 0.22))
      }
    }

    const out = document.createElement('canvas')
    out.width = base.width + pad * 2
    out.height = base.height + pad * 2
    const o = out.getContext('2d')
    const glowColor = name === 'player' || name === 'ufo' ? theme.via : variant === 'gold' ? GOLD : KIND_COLOR[name]
    o.shadowColor = alpha(variant === 'flash' ? '#ffffff' : glowColor, 0.75)
    o.shadowBlur = glow
    o.drawImage(base, pad, pad)
    return { canvas: out, pad: pad / k, w: nc * px, h: nr * px, k }
  }

  function sprite(name, frame, variant, x, y, px, a = 1) {
    const key = `${name}:${frame}:${variant}`
    let img = cache.get(key)
    if (!img) {
      img = bake(name, frame, variant, px)
      cache.set(key, img)
    }
    ctx.globalAlpha = a
    ctx.drawImage(
      img.canvas,
      x - img.w / 2 - img.pad,
      y - img.h / 2 - img.pad,
      img.canvas.width / img.k,
      img.canvas.height / img.k,
    )
    ctx.globalAlpha = 1
  }

  /* ---------- pozadina ---------- */

  function makeStars() {
    const count = Math.round((width * height) / 7000)
    const tints = [theme.from, theme.via, theme.to]
    stars = Array.from({ length: count }, () => {
      const depth = Math.random()
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        size: 0.5 + depth * 1.4,
        speed: 6 + depth * 26,
        phase: Math.random() * Math.PI * 2,
        color: Math.random() < 0.14 ? tints[Math.floor(Math.random() * 3)] : theme.muted,
        base: 0.25 + depth * 0.55,
      }
    })
  }

  function drawBackground(dt, elapsed) {
    ctx.fillStyle = theme.ink
    ctx.fillRect(0, 0, width, height)

    // Meke "magline" u bojama logotipa.
    const glows = [
      [0.12, 0.05, theme.from, 0.1],
      [0.92, 0.2, theme.to, 0.1],
      [0.5, 1.1, theme.via, 0.12],
    ]
    for (const [gx, gy, color, a] of glows) {
      const r = Math.max(width, height) * 0.55
      const g = ctx.createRadialGradient(gx * width, gy * height, 0, gx * width, gy * height, r)
      g.addColorStop(0, alpha(color, a))
      g.addColorStop(1, alpha(color, 0))
      ctx.fillStyle = g
      ctx.fillRect(0, 0, width, height)
    }

    for (const s of stars) {
      if (!reducedMotion) {
        s.y += s.speed * dt
        if (s.y > height) {
          s.y -= height
          s.x = Math.random() * width
        }
      }
      const twinkle = reducedMotion ? 1 : 0.65 + 0.35 * Math.sin(elapsed * 2.2 + s.phase)
      ctx.globalAlpha = s.base * twinkle
      ctx.fillStyle = s.color
      ctx.fillRect(s.x, s.y, s.size, s.size)
    }
    ctx.globalAlpha = 1
  }

  /* ---------- svet ---------- */

  function drawGround(view) {
    // Linija "pod heap-a" u gradijentu logotipa.
    const floor = ctx.createLinearGradient(0, 0, WORLD_W, 0)
    floor.addColorStop(0, alpha(theme.from, 0))
    floor.addColorStop(0.2, alpha(theme.from, 0.55))
    floor.addColorStop(0.5, alpha(theme.via, 0.7))
    floor.addColorStop(0.8, alpha(theme.to, 0.55))
    floor.addColorStop(1, alpha(theme.to, 0))
    ctx.fillStyle = floor
    ctx.fillRect(0, GROUND_Y, WORLD_W, 1.5)

    // OOM granica: jedva vidljiva, pulsira crveno kada formacija priđe.
    const d = view.danger
    const pulse = d > 0 && !reducedMotion ? 0.5 + 0.5 * Math.sin(view.elapsed * (6 + d * 10)) : 1
    ctx.save()
    ctx.strokeStyle = alpha(theme.danger, 0.12 + d * 0.55 * pulse)
    ctx.lineWidth = 1.5
    ctx.setLineDash([8, 8])
    ctx.lineDashOffset = reducedMotion ? 0 : -view.elapsed * 20
    ctx.beginPath()
    ctx.moveTo(0, OOM_Y)
    ctx.lineTo(WORLD_W, OOM_Y)
    ctx.stroke()
    ctx.restore()
    if (d > 0) {
      const g = ctx.createLinearGradient(0, OOM_Y - 60, 0, OOM_Y)
      g.addColorStop(0, alpha(theme.danger, 0))
      g.addColorStop(1, alpha(theme.danger, 0.16 * d * pulse))
      ctx.fillStyle = g
      ctx.fillRect(0, OOM_Y - 60, WORLD_W, 60)
    }
  }

  function drawBunkers(bunkers) {
    const { cols, rows, cell } = BUNKER
    // Bunkeri su blokovi memorije: mreža ćelija, svetliji gornji red.
    const body = mix(theme.raised, theme.to, 0.28)
    const edge = mix(theme.line, theme.to, 0.55)
    for (const b of bunkers) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (!b.cells[r * cols + c]) continue
          const exposed = r === 0 || !b.cells[(r - 1) * cols + c]
          ctx.fillStyle = exposed ? edge : body
          ctx.fillRect(b.x + c * cell + 0.4, b.y + r * cell + 0.4, cell - 0.8, cell - 0.8)
        }
      }
    }
  }

  function drawInvaders(view) {
    const introT = INTRO - view.intro
    for (const inv of view.invaders) {
      let y = inv.y
      let a = 1
      if (view.intro > 0) {
        const t = clamp01((introT - inv.delay) / 0.38)
        if (t <= 0) continue
        y -= reducedMotion ? 0 : (1 - easeOutBack(t)) * 36
        a = t
      }
      if (inv.appear !== undefined && inv.appear < 1) {
        // Allocation spike: novi red "izranja" odozgo.
        y -= reducedMotion ? 0 : (1 - easeOutBack(inv.appear)) * 30
        a = inv.appear
      }
      const variant =
        inv.flash > 0 ? 'flash' : inv.gold ? 'gold' : inv.kind === 'dimm' && inv.hp === 1 ? 'hurt' : 'normal'
      if (inv.gold && !reducedMotion) {
        const pulse = 0.5 + 0.5 * Math.sin(view.elapsed * 6 + inv.id)
        const g = ctx.createRadialGradient(inv.x, y, 4, inv.x, y, 38)
        g.addColorStop(0, alpha(GOLD, 0.28 * pulse))
        g.addColorStop(1, alpha(GOLD, 0))
        ctx.fillStyle = g
        ctx.fillRect(inv.x - 38, y - 38, 76, 76)
      }
      if (inv.dive && inv.dive.delay <= 0 && !reducedMotion) {
        // Trag ronioca.
        ctx.fillStyle = alpha(theme.danger, 0.18)
        ctx.beginPath()
        ctx.moveTo(inv.x - inv.w / 3, y - inv.h / 2)
        ctx.lineTo(inv.x + inv.w / 3, y - inv.h / 2)
        ctx.lineTo(inv.x, y - inv.h / 2 - 34)
        ctx.closePath()
        ctx.fill()
      }
      sprite(inv.kind, view.frame, variant, inv.x, y, PX, a)
    }
  }

  function drawUfo(ufo, elapsed) {
    if (!ufo) return
    // Snop svetla ispod tanjira.
    const g = ctx.createLinearGradient(0, ufo.y, 0, ufo.y + 90)
    g.addColorStop(0, alpha(theme.via, 0.22))
    g.addColorStop(1, alpha(theme.via, 0))
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(ufo.x - 14, ufo.y + 8)
    ctx.lineTo(ufo.x + 14, ufo.y + 8)
    ctx.lineTo(ufo.x + 40, ufo.y + 90)
    ctx.lineTo(ufo.x - 40, ufo.y + 90)
    ctx.closePath()
    ctx.fill()
    const frame = reducedMotion ? 0 : Math.floor(elapsed * 8) % 2
    sprite('ufo', frame, 'normal', ufo.x, ufo.y, UFO_PX)
  }

  function drawShots(shots) {
    const k = scale * dpr
    ctx.save()
    ctx.shadowColor = theme.via
    ctx.shadowBlur = 10 * k
    for (const shot of shots) {
      const len = shot.pierce ? 42 : 30
      const w = shot.pierce ? 6 : 4
      ctx.save()
      ctx.translate(shot.x, shot.y)
      // Hici iz lepeze (G1 Regions) su nagnuti u pravcu leta.
      if (shot.vx) ctx.rotate(Math.atan2(shot.vx, 920))
      const g = ctx.createLinearGradient(0, 0, 0, len)
      g.addColorStop(0, '#ffffff')
      g.addColorStop(0.35, shot.pierce ? theme.to : theme.from)
      g.addColorStop(1, alpha(theme.via, 0))
      ctx.fillStyle = g
      if (shot.pierce) ctx.shadowColor = theme.to
      ctx.beginPath()
      ctx.roundRect(-w / 2, 0, w, len, w / 2)
      ctx.fill()
      ctx.restore()
    }
    ctx.restore()
  }

  function drawBolts(bolts, elapsed) {
    const k = scale * dpr
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const bolt of bolts) {
      const flip = reducedMotion ? 1 : Math.floor(elapsed * 14 + bolt.id) % 2 ? 1 : -1
      ctx.beginPath()
      for (let i = 0; i <= 4; i++) {
        const x = bolt.x + (i % 2 ? 4 : -4) * flip
        const y = bolt.y + (i * 22) / 4
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.shadowColor = theme.danger
      ctx.shadowBlur = 12 * k
      ctx.strokeStyle = theme.danger
      ctx.lineWidth = 3.5
      ctx.stroke()
      ctx.shadowBlur = 0
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
      ctx.lineWidth = 1.2
      ctx.stroke()
    }
    ctx.restore()
  }

  /** Kapsule power-upova: zaobljena pločica sa kratkom oznakom, blago se ljulja dok pada. */
  function drawPickups(pickups, elapsed) {
    const k = scale * dpr
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const p of pickups) {
      const color = POWER_COLOR[p.kind]
      const sway = reducedMotion ? 0 : Math.sin(p.age * 4 + p.id) * 0.12
      const pulse = reducedMotion ? 1 : 0.75 + 0.25 * Math.sin(elapsed * 8 + p.id)
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(sway)
      ctx.shadowColor = color
      ctx.shadowBlur = 16 * k * pulse
      ctx.fillStyle = alpha(theme.panel, 0.92)
      ctx.strokeStyle = color
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(-PICKUP.w / 2, -PICKUP.h / 2, PICKUP.w, PICKUP.h, PICKUP.h / 2)
      ctx.fill()
      ctx.stroke()
      ctx.shadowBlur = 0
      ctx.fillStyle = color
      ctx.font = `700 12px ${MONO}`
      ctx.fillText(POWERS[p.kind].short, 0, 1)
      ctx.restore()
      // Ime ispod kapsule, da se zna šta se kupi.
      ctx.globalAlpha = 0.7
      ctx.fillStyle = theme.fg
      ctx.font = `600 9px ${MONO}`
      ctx.fillText(POWERS[p.kind].label, p.x, p.y + PICKUP.h / 2 + 9)
      ctx.globalAlpha = 1
    }
    ctx.restore()
  }

  /** Exception storm: crveni marker na vrhu i blaga kolona gde će izuzetak pasti. */
  function drawWarnings(warnings, elapsed) {
    for (const w of warnings) {
      const t = 1 - w.t / 0.75
      const blink = reducedMotion ? 1 : 0.6 + 0.4 * Math.sin(elapsed * 30)
      const g = ctx.createLinearGradient(0, 0, 0, PLAYER_Y)
      g.addColorStop(0, alpha(theme.danger, 0.22 * t))
      g.addColorStop(1, alpha(theme.danger, 0))
      ctx.fillStyle = g
      ctx.fillRect(w.x - 7, 0, 14, PLAYER_Y)
      ctx.fillStyle = alpha(theme.danger, (0.5 + 0.5 * t) * blink)
      ctx.beginPath()
      ctx.moveTo(w.x - 8, 6)
      ctx.lineTo(w.x + 8, 6)
      ctx.lineTo(w.x, 18)
      ctx.closePath()
      ctx.fill()
    }
  }

  /** Stop-the-World: hladan plavi ton preko polja i ram koji "pulsira". */
  function drawFreeze(view) {
    const left = view.powers.freeze
    if (left <= 0) return
    const fade = Math.min(1, left / 0.5)
    ctx.fillStyle = alpha(POWER_COLOR.freeze, 0.07 * fade)
    ctx.fillRect(0, 0, WORLD_W, WORLD_H)
    ctx.strokeStyle = alpha(POWER_COLOR.freeze, 0.45 * fade)
    ctx.lineWidth = 2
    ctx.strokeRect(4, 4, WORLD_W - 8, WORLD_H - 8)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.font = `700 12px ${MONO}`
    ctx.fillStyle = alpha(POWER_COLOR.freeze, 0.85 * fade)
    ctx.fillText(`|| Stop-the-World ${left.toFixed(1)}s`, 14, 14)
  }

  /** Najava nasumičnog događaja na sredini polja. */
  function drawBanner(dt) {
    if (!banner) return
    banner.age += dt
    const life = 2.2
    if (banner.age >= life) {
      banner = null
      return
    }
    const t = banner.age / life
    const a = t < 0.1 ? t / 0.1 : t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1
    const pop = reducedMotion ? 1 : easeOutBack(clamp01(banner.age / 0.3))
    ctx.save()
    ctx.globalAlpha = a
    ctx.translate(WORLD_W / 2, WORLD_H * 0.42)
    ctx.scale(pop * bannerScale, pop * bannerScale)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const line = ctx.createLinearGradient(-200, 0, 200, 0)
    line.addColorStop(0, alpha(banner.color, 0))
    line.addColorStop(0.5, alpha(banner.color, 0.18))
    line.addColorStop(1, alpha(banner.color, 0))
    ctx.fillStyle = line
    ctx.fillRect(-320, -34, 640, 68)
    ctx.shadowColor = banner.color
    ctx.shadowBlur = 18 * scale * dpr
    ctx.fillStyle = banner.color
    ctx.font = `800 30px ${MONO}`
    ctx.fillText(banner.title, 0, -8)
    ctx.shadowBlur = 0
    ctx.fillStyle = theme.fg
    ctx.font = `500 13px ${MONO}`
    ctx.fillText(banner.sub, 0, 20)
    ctx.restore()
  }

  function drawPlayer(view) {
    const { player, powers, shield, elapsed } = view
    const power = powers.rapid
    if (!player.alive) return
    const blink = player.invuln > 0 && Math.floor(elapsed * 14) % 2 === 0
    const x = player.x
    const y = PLAYER_Y
    const h = SPRITES.player.frames[0].length * PLAYER_PX

    // Plamen motora.
    const flicker = reducedMotion ? 1 : 0.75 + Math.random() * 0.35
    const flame = ctx.createLinearGradient(0, y + h / 2 - 2, 0, y + h / 2 + 18 * flicker)
    flame.addColorStop(0, alpha(theme.from, 0.9))
    flame.addColorStop(1, alpha(theme.via, 0))
    ctx.fillStyle = flame
    for (const dx of [-17, 17]) {
      ctx.beginPath()
      ctx.moveTo(x + dx - 5, y + h / 2 - 2)
      ctx.lineTo(x + dx + 5, y + h / 2 - 2)
      ctx.lineTo(x + dx, y + h / 2 + 16 * flicker)
      ctx.closePath()
      ctx.fill()
    }

    // Parallel GC: aura oko broda dok traje pojačanje.
    if (power > 0) {
      const fade = Math.min(1, power / 1.2)
      const pulse = reducedMotion ? 1 : 0.8 + 0.2 * Math.sin(elapsed * 10)
      const g = ctx.createRadialGradient(x, y, 8, x, y, 56)
      g.addColorStop(0, alpha(theme.to, 0))
      g.addColorStop(0.7, alpha(theme.to, 0.22 * fade * pulse))
      g.addColorStop(1, alpha(theme.to, 0))
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, 56, 0, Math.PI * 2)
      ctx.fill()
    }

    sprite('player', 0, 'normal', x, y, PLAYER_PX, blink ? 0.3 : 1)

    // SoftReference: štit oko broda.
    if (shield) {
      const pulse = reducedMotion ? 1 : 0.75 + 0.25 * Math.sin(elapsed * 5)
      ctx.save()
      ctx.strokeStyle = alpha(POWER_COLOR.shield, 0.7 * pulse)
      ctx.shadowColor = POWER_COLOR.shield
      ctx.shadowBlur = 12 * scale * dpr
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(x, y - 2, 44, 30, 0, Math.PI, 0)
      ctx.stroke()
      ctx.fillStyle = alpha(POWER_COLOR.shield, 0.07)
      ctx.fill()
      ctx.restore()
    }

    // Bljesak na vrhu topa pri pucnju.
    if (player.flash > 0) {
      const g = ctx.createRadialGradient(x, y - h / 2 - 2, 0, x, y - h / 2 - 2, 16)
      g.addColorStop(0, 'rgba(255, 255, 255, 0.9)')
      g.addColorStop(1, alpha(theme.from, 0))
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y - h / 2 - 2, 16, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  /** Talas "GC sweep" prelazi preko polja između dva talasa. */
  function drawSweep(view) {
    if (view.pause <= 0) return
    const t = 1 - view.pause / WAVE_PAUSE
    const y = t * WORLD_H
    const g = ctx.createLinearGradient(0, y - 80, 0, y)
    g.addColorStop(0, alpha(theme.via, 0))
    g.addColorStop(1, alpha(theme.via, 0.28))
    ctx.fillStyle = g
    ctx.fillRect(0, y - 80, WORLD_W, 80)
    const line = ctx.createLinearGradient(0, 0, WORLD_W, 0)
    line.addColorStop(0, theme.from)
    line.addColorStop(0.5, theme.via)
    line.addColorStop(1, theme.to)
    ctx.fillStyle = line
    ctx.fillRect(0, y - 1, WORLD_W, 2)
  }

  function drawEffects(dt) {
    particles = particles.filter((p) => (p.age += dt) < p.life)
    for (const p of particles) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= 0.94
      p.vy = p.vy * 0.94 + 260 * dt
      ctx.globalAlpha = 1 - p.age / p.life
      ctx.fillStyle = p.color
      if (p.glyph) {
        ctx.font = `700 ${p.size}px ${MONO}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(p.glyph, p.x, p.y)
      } else {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
      }
    }

    rings = rings.filter((r) => (r.age += dt) < r.life)
    for (const r of rings) {
      const t = r.age / r.life
      ctx.globalAlpha = (1 - t) * 0.8
      ctx.strokeStyle = r.color
      ctx.lineWidth = 2.5 * (1 - t) + 0.5
      ctx.beginPath()
      ctx.arc(r.x, r.y, r.radius * (0.2 + 0.8 * Math.sqrt(t)), 0, Math.PI * 2)
      ctx.stroke()
    }

    texts = texts.filter((f) => (f.age += dt) < 0.9)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const f of texts) {
      const t = f.age / 0.9
      ctx.globalAlpha = t < 0.15 ? t / 0.15 : 1 - Math.max(0, (t - 0.5) / 0.5)
      ctx.font = `700 ${f.size}px ${MONO}`
      ctx.fillStyle = f.color
      ctx.fillText(f.text, f.x, f.y - (reducedMotion ? 0 : t * 28))
    }
    ctx.globalAlpha = 1
  }

  function drawHitFlash(dt) {
    if (hitFlash <= 0) return
    hitFlash = Math.max(0, hitFlash - dt * 2.2)
    const g = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.3,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.75,
    )
    g.addColorStop(0, alpha(theme.danger, 0))
    g.addColorStop(1, alpha(theme.danger, 0.45 * hitFlash))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, width, height)
  }

  /* ---------- javni API ---------- */

  function explode(x, y, color, { count = 18, power = 1, ring = true } = {}) {
    if (reducedMotion) return
    const colors = Array.isArray(color) ? color : [color]
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = (80 + Math.random() * 220) * power
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        size: PX * (0.6 + Math.random() * 0.6),
        life: 0.45 + Math.random() * 0.4,
        age: 0,
        color: Math.random() < 0.15 ? '#ffffff' : colors[i % colors.length],
      })
    }
    if (ring) rings.push({ x, y, radius: 34 * power, life: 0.35, age: 0, color: colors[0] })
  }

  return {
    kindColor: (kind) => KIND_COLOR[kind],
    powerColor: (kind) => POWER_COLOR[kind],
    goldColor: () => GOLD,
    /** Opasni događaji su crveni, povoljni u boji logotipa ili zlatni. */
    eventColor: (id) =>
      ({ divers: theme.danger, storm: theme.danger, golden: GOLD, alloc: theme.from, supply: theme.to })[id],

    banner(title, sub, color = theme.danger) {
      banner = { title, sub, color, age: 0 }
    },

    /** Full GC: talas preko celog polja. */
    shockwave(x, y) {
      rings.push({ x, y, radius: 700, life: 0.7, age: 0, color: '#ffffff' })
      rings.push({ x, y, radius: 520, life: 0.55, age: 0, color: theme.via })
    },

    resize(w, h) {
      width = w
      height = h
      dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      scale = Math.min(w / WORLD_W, h / WORLD_H)
      ox = (w - WORLD_W * scale) / 2
      oy = (h - WORLD_H * scale) / 2
      cache.clear()
      makeStars()
    },

    explode,

    /** X u koordinatama prozora → x sveta (dodir na telefonu). */
    worldX(clientX) {
      const rect = canvas.getBoundingClientRect()
      return (clientX - rect.left - ox) / scale
    },

    /** Tačka sveta u koordinatama prozora, za iskakuće oznake GameShell-a. */
    clientPoint(x, y) {
      const rect = canvas.getBoundingClientRect()
      return { x: rect.left + ox + x * scale, y: rect.top + oy + y * scale }
    },

    /** Uništen protivnik: krhotine u boji objekta, prsten i oslobođeni bitovi (0 i 1) koji se rasipaju. */
    kill(x, y, kind) {
      explode(x, y, KIND_COLOR[kind], { count: 12 })
      if (reducedMotion) return
      for (let i = 0; i < 8; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.4
        const speed = 60 + Math.random() * 140
        particles.push({
          x: x + (Math.random() - 0.5) * 16,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 11 + Math.random() * 5,
          life: 0.6 + Math.random() * 0.4,
          age: 0,
          color: Math.random() < 0.3 ? '#ffffff' : KIND_COLOR[kind],
          glyph: Math.random() < 0.5 ? '0' : '1',
        })
      }
    },

    /** Sitna prašina kada hitac zagrize bunker ili pogodi RAM modul. */
    dust(x, y, color, up = true) {
      if (reducedMotion) return
      for (let i = 0; i < 6; i++) {
        particles.push({
          x,
          y,
          vx: (Math.random() - 0.5) * 120,
          vy: (up ? 1 : -1) * (40 + Math.random() * 80),
          size: 2 + Math.random() * 2,
          life: 0.3 + Math.random() * 0.2,
          age: 0,
          color,
        })
      }
    },

    bunkerColor: () => mix(theme.line, theme.to, 0.55),

    /** Brod pogođen: veća eksplozija u gradijentu, crveni rub ekrana. */
    playerHit(x, y) {
      explode(x, y, [theme.from, theme.via, theme.to, theme.danger], { count: 36, power: 1.6 })
      hitFlash = 1
    },

    floatText(x, y, text, color = theme.fg, size = 15) {
      texts.push({ x, y, text, color, size, age: 0 })
    },

    shake(amount) {
      if (!reducedMotion) shake = Math.max(shake, amount)
    },

    draw(view, dt) {
      if (width <= 0 || height <= 0) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawBackground(dt, view.elapsed)

      let sx = 0
      let sy = 0
      if (shake > 0) {
        sx = (Math.random() - 0.5) * shake
        sy = (Math.random() - 0.5) * shake
        shake = Math.max(0, shake - dt * 40)
      }
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (ox + sx), dpr * (oy + sy))

      drawGround(view)
      drawBunkers(view.bunkers)
      drawInvaders(view)
      drawWarnings(view.warnings, view.elapsed)
      drawUfo(view.ufo, view.elapsed)
      drawBolts(view.bolts, view.elapsed)
      drawShots(view.shots)
      drawPickups(view.pickups, view.elapsed)
      drawPlayer(view)
      drawSweep(view)
      drawFreeze(view)
      drawEffects(dt)
      drawBanner(dt)

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawHitFlash(dt)
    },
  }
}
