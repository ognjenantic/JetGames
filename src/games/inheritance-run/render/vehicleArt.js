import { CODE_COLORS } from './syntax.js'

/*
 * Crtanje vozila otpozadi po `look` opisu klase (static look u vehicles/types/).
 * Izvedena klasa nasleđuje look roditelja i menja samo deo, pa SportsCar liči na Car,
 * a RaceCar na SportsCar sa krilom. Sve mere su u jedinicama staze (1 = traka),
 * `s` je broj piksela po jedinici na dubini vozila. Koordinatni početak je tačka
 * gde vozilo dodiruje tlo, y raste naniže.
 */

const TAIL = '#ff4d6a'
const TIRE = '#0d0d10'
const JACKET = '#3a3d44'
const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace'

function rgb(hex6) {
  const value = parseInt(hex6.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}
const alpha = (hex6, a) => {
  const [r, g, b] = rgb(hex6)
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

function bodyGradient(ctx, theme, w) {
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0)
  g.addColorStop(0, theme.from)
  g.addColorStop(0.5, theme.via)
  g.addColorStop(1, theme.to)
  return g
}

function tailLight(ctx, x, y, w, h) {
  ctx.save()
  ctx.shadowColor = TAIL
  ctx.shadowBlur = 12
  ctx.fillStyle = TAIL
  ctx.fillRect(x, y, w, h)
  ctx.restore()
}

/** Tablica sa imenom klase (samo kad je dovoljno velika da se pročita). */
function plate(ctx, text, cx, cy, w, h) {
  const size = Math.round(h * 0.78)
  if (size < 7) return
  ctx.fillStyle = alpha('#0e0e11', 0.88)
  ctx.beginPath()
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h * 0.2)
  ctx.fill()
  ctx.font = `700 ${size}px ${MONO}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = CODE_COLORS.type
  ctx.fillText(text, cx, cy + 0.5, w * 0.92)
}

/* ---------- automobili i kamioni ---------- */

function drawCar(ctx, look, s, theme, name) {
  const W = look.width * s
  const bodyH = look.body * s
  const lift = look.lift * s
  const wheelH = look.wheel * s
  const wheelW = look.wheelW * s
  const top = -(lift + bodyH) // gornja ivica karoserije

  // Točkovi (iza karoserije).
  ctx.fillStyle = TIRE
  ctx.beginPath()
  ctx.roundRect(-W / 2 - wheelW * 0.15, -wheelH, wheelW, wheelH, wheelW * 0.3)
  ctx.roundRect(W / 2 - wheelW * 0.85, -wheelH, wheelW, wheelH, wheelW * 0.3)
  ctx.fill()
  if (look.lift > 0.2) {
    // Visoko vešanje: vidljive opruge između točkova i karoserije.
    ctx.strokeStyle = alpha(theme.fg, 0.5)
    ctx.lineWidth = Math.max(1, s * 0.012)
    for (const side of [-1, 1]) {
      ctx.beginPath()
      for (let i = 0; i <= 6; i++) {
        const y = -wheelH * 0.6 - ((lift - wheelH * 0.1) * i) / 6
        ctx.lineTo(side * (W / 2 - wheelW * 1.2) + (i % 2 ? 4 : -4) * (s / 200), y)
      }
      ctx.stroke()
    }
  }

  // Cisterna (Tanker): veliki valjak koji se otpozadi vidi kao krug.
  if (look.tank) {
    const r = W * 0.44
    const cy = top - r * 0.62
    const metal = ctx.createRadialGradient(-r * 0.3, cy - r * 0.3, r * 0.1, 0, cy, r)
    metal.addColorStop(0, '#f1f2f4')
    metal.addColorStop(0.6, '#9da0a8')
    metal.addColorStop(1, '#4b4e55')
    ctx.fillStyle = metal
    ctx.beginPath()
    ctx.arc(0, cy, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = theme.via
    ctx.lineWidth = Math.max(2, r * 0.12)
    ctx.beginPath()
    ctx.arc(0, cy, r * 0.82, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Kabina: staklo (trapez) ili visoka kutija (Van, Truck).
  if (look.cabin > 0) {
    const cw = W * look.cabin
    const ch = look.cabinH * s
    if (look.cabinH >= 0.3) {
      ctx.fillStyle = bodyGradient(ctx, theme, W)
      ctx.beginPath()
      ctx.roundRect(-cw / 2, top - ch, cw, ch + 2, Math.min(8, ch * 0.1))
      ctx.fill()
      ctx.fillStyle = alpha('#0e0e11', 0.3)
      ctx.fillRect(-cw / 2, top - ch, cw, ch + 2)
      // Dvoja zadnja vrata sa prozorima.
      ctx.fillStyle = alpha('#0e0e11', 0.8)
      const gap = Math.max(1, cw * 0.02)
      ctx.fillRect(-cw * 0.4, top - ch * 0.88, cw * 0.4 - gap, ch * 0.3)
      ctx.fillRect(gap, top - ch * 0.88, cw * 0.4 - gap, ch * 0.3)
      ctx.fillStyle = alpha(theme.fg, 0.25)
      ctx.fillRect(-gap / 2, top - ch, gap, ch)
    } else {
      ctx.fillStyle = alpha('#0e0e11', 0.88)
      ctx.beginPath()
      ctx.moveTo(-cw / 2, top)
      ctx.lineTo(-cw * 0.38, top - ch)
      ctx.lineTo(cw * 0.38, top - ch)
      ctx.lineTo(cw / 2, top)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = alpha(theme.fg, 0.25)
      ctx.lineWidth = Math.max(1, s * 0.006)
      ctx.stroke()
    }
    if (look.roofLights) {
      ctx.save()
      ctx.shadowColor = '#fff6c8'
      ctx.shadowBlur = 14
      ctx.fillStyle = '#fff6c8'
      for (let i = 0; i < 4; i++) {
        ctx.beginPath()
        ctx.arc(-cw * 0.27 + (i * cw * 0.54) / 3, top - ch - s * 0.03, s * 0.022, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
  }

  // Rol-bar (DuneBuggy): otvoren ram i kaciga vozača.
  if (look.cage) {
    const h = 0.3 * s
    ctx.fillStyle = theme.accent
    ctx.beginPath()
    ctx.arc(0, top - h * 0.45, s * 0.065, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = alpha(theme.fg, 0.75)
    ctx.lineWidth = Math.max(2, s * 0.022)
    ctx.beginPath()
    ctx.moveTo(-W * 0.36, top)
    ctx.lineTo(-W * 0.26, top - h)
    ctx.lineTo(W * 0.26, top - h)
    ctx.lineTo(W * 0.36, top)
    ctx.moveTo(-W * 0.31, top - h * 0.5)
    ctx.lineTo(W * 0.31, top - h * 0.5)
    ctx.stroke()
  }

  // Karoserija u gradijentu logotipa.
  ctx.fillStyle = bodyGradient(ctx, theme, W)
  ctx.beginPath()
  ctx.roundRect(-W / 2, top, W, bodyH, bodyH * 0.2)
  ctx.fill()
  ctx.fillStyle = alpha('#0e0e11', 0.25)
  ctx.fillRect(-W / 2 + bodyH * 0.1, top + bodyH * 0.82, W - bodyH * 0.2, bodyH * 0.18)

  // Rezervni točak na zadnjim vratima (OffRoadCar).
  if (look.spare) {
    const r = bodyH * 0.62
    const cy = top - r * 0.2 // okačen na vrata, viri iznad karoserije
    ctx.fillStyle = TIRE
    ctx.beginPath()
    ctx.arc(0, cy, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = alpha(theme.fg, 0.45)
    ctx.lineWidth = Math.max(1, r * 0.18)
    ctx.beginPath()
    ctx.arc(0, cy, r * 0.5, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Krilo (RaceCar, DragRacer).
  if (look.spoiler) {
    const y = top - (look.cabinH + 0.06) * s
    ctx.fillStyle = '#0e0e11'
    ctx.fillRect(-W * 0.3, y, s * 0.02, top - y)
    ctx.fillRect(W * 0.3 - s * 0.02, y, s * 0.02, top - y)
    ctx.fillStyle = theme.to
    ctx.beginPath()
    ctx.roundRect(-W * 0.52, y - s * 0.04, W * 1.04, s * 0.045, s * 0.01)
    ctx.fill()
  }

  const lightW = W * 0.17
  const lightH = Math.max(2, bodyH * 0.17)
  tailLight(ctx, -W * 0.46, top + bodyH * 0.18, lightW, lightH)
  tailLight(ctx, W * 0.46 - lightW, top + bodyH * 0.18, lightW, lightH)

  // Startni broj (RaceCar, RallyCar).
  if (look.number) {
    const r = bodyH * 0.27
    ctx.fillStyle = '#f1f2f4'
    ctx.beginPath()
    ctx.arc(-W * 0.36, top + bodyH * 0.58, r, 0, Math.PI * 2)
    ctx.fill()
    if (r > 5) {
      ctx.fillStyle = '#0e0e11'
      ctx.font = `700 ${Math.round(r * 1.1)}px ${MONO}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('01', -W * 0.36, top + bodyH * 0.6)
    }
  }

  plate(ctx, name, 0, top + bodyH * 0.55, Math.min(W * 0.46, Math.max(W * 0.32, bodyH * 1.6)), bodyH * 0.34)
}

/* ---------- dvotočkaši ---------- */

function drawBike(ctx, look, s, theme) {
  const W = look.width * s
  const wheelH = look.wheel * s
  const wheelW = look.wheelW * s
  const bodyH = look.body * s
  const seat = -wheelH * 0.72 // visina sedišta

  // Točak (otpozadi se vidi kao uska guma).
  ctx.fillStyle = TIRE
  ctx.beginPath()
  ctx.roundRect(-wheelW / 2, -wheelH, wheelW, wheelH, wheelW / 2)
  ctx.fill()

  // Auspusi (Motorcycle i naslednici).
  if (look.exhaust) {
    ctx.fillStyle = '#9da0a8'
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.arc(side * W * 0.42, seat + bodyH * 0.6, s * 0.028, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Zadnji deo: blatobran i sedište, aerodinamičan rep kod SuperBike-a.
  ctx.fillStyle = bodyGradient(ctx, theme, W)
  ctx.beginPath()
  if (look.fairing) {
    ctx.moveTo(-W / 2, seat + bodyH * 0.4)
    ctx.quadraticCurveTo(0, seat - bodyH * 1.1, W / 2, seat + bodyH * 0.4)
    ctx.lineTo(W * 0.3, seat + bodyH)
    ctx.lineTo(-W * 0.3, seat + bodyH)
    ctx.closePath()
  } else {
    ctx.roundRect(-W / 2, seat, W, Math.max(2, bodyH), Math.max(1, bodyH * 0.3))
  }
  ctx.fill()
  if (bodyH > 4) tailLight(ctx, -W * 0.18, seat + bodyH * 0.15, W * 0.36, Math.max(2, bodyH * 0.18))

  // Vozač: stoji na pedalama (Bmx), legao na rezervoar (SuperBike) ili seda uspravno.
  const standing = look.stand ? 0.16 * s : 0
  const torsoH = (look.fairing ? 0.16 : 0.26) * s
  const hip = seat - (look.fairing ? bodyH * 0.6 : 0) - standing
  const shoulders = Math.max(W * 0.95, 0.24 * s)
  if (look.stand) {
    ctx.strokeStyle = JACKET
    ctx.lineWidth = Math.max(2, s * 0.03)
    ctx.beginPath()
    ctx.moveTo(-s * 0.05, hip)
    ctx.lineTo(-s * 0.07, seat + bodyH)
    ctx.moveTo(s * 0.05, hip)
    ctx.lineTo(s * 0.07, seat + bodyH)
    ctx.stroke()
  }
  ctx.fillStyle = JACKET
  ctx.beginPath()
  ctx.moveTo(-s * 0.08, hip)
  ctx.lineTo(-shoulders / 2, hip - torsoH)
  ctx.lineTo(shoulders / 2, hip - torsoH)
  ctx.lineTo(s * 0.08, hip)
  ctx.closePath()
  ctx.fill()

  // Volan chopper-a: visoke ručke iznad ramena.
  if (look.bars) {
    ctx.strokeStyle = '#c8cad0'
    ctx.lineWidth = Math.max(1.5, s * 0.016)
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(side * shoulders * 0.3, hip - torsoH * 0.5)
      ctx.lineTo(side * shoulders * 0.75, hip - torsoH * 1.35)
      ctx.lineTo(side * shoulders * 0.62, hip - torsoH * 1.45)
      ctx.stroke()
    }
  }

  // Kaciga u boji proizvoda.
  const r = 0.075 * s
  const helmet = ctx.createLinearGradient(-r, 0, r, 0)
  helmet.addColorStop(0, theme.from)
  helmet.addColorStop(1, theme.to)
  ctx.fillStyle = helmet
  ctx.beginPath()
  ctx.arc(0, hip - torsoH - r * 0.85, r, 0, Math.PI * 2)
  ctx.fill()
}

/**
 * Crta vozilo. `pop` (0..1) je animacija promene klase: vozilo naraste pa se slegne.
 * `shadowY` / `shadowAlpha`: senka na tlu kad je vozilo u vazduhu.
 */
export function drawVehicle(ctx, { look, name, cx, ground, s, tilt, bob, theme, pop = 0, shadowY = ground, shadowAlpha = 1 }) {
  // Senka i neon na tlu ispod vozila (u letu ostaje na tlu i bledi).
  const shadowW = Math.max(look.width, 0.4) * s
  if (shadowAlpha > 0.02) {
    const glow = ctx.createRadialGradient(cx, shadowY, 0, cx, shadowY, shadowW)
    glow.addColorStop(0, alpha(theme.accent, 0.45 * shadowAlpha))
    glow.addColorStop(1, alpha(theme.accent, 0))
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.ellipse(cx, shadowY, shadowW, shadowW * 0.22, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.save()
  ctx.translate(cx, ground + bob)
  ctx.rotate(tilt)
  const scale = 1 + pop * 0.22
  ctx.scale(scale, scale)
  if (look.family === 'bike') drawBike(ctx, look, s, theme)
  else drawCar(ctx, look, s, theme, name)
  ctx.restore()
}
