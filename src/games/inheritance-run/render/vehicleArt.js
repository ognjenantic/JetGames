import { CODE_COLORS } from './syntax.js'
import { box, createView, cylinder, line, onQuad, quadPart, shade, sphere } from './solid.js'
import { drawText } from './text.js'

/*
 * Vozilo kao malo 3D telo (render/solid.js) po `look` opisu klase (static look u
 * vehicles/types/). Kamera je iza i iznad, pa se vidi zadnja strana, krov i malo boka
 * (2.5D). Izvedena klasa nasleđuje look roditelja i menja samo deo, pa SportsCar liči
 * na Car, a RaceCar na SportsCar sa krilom.
 *
 * Lokalne koordinate vozila (jedinice staze, 1 = traka): x bočno od sredine, y uvis
 * od tla, z napred od zadnjeg branika (do look.length).
 */

const TAIL = '#ff4d6a'
const TIRE = '#141418'
const RIM = '#55585f'
const CHROME = '#c8cad0'
const GLASS = '#10141c'
const JACKET = '#33363e'
const DARK = '#1b1c20'

function rgb(hex6) {
  const value = parseInt(hex6.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}
const alpha = (hex6, a) => {
  const [r, g, b] = rgb(hex6)
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

/** Gradijent logotipa preko zadnje strane / krova (s leva na desno na ekranu). */
const paintGradient = (ctx, theme) => (pts) => {
  const xs = pts.map((p) => p[0])
  const g = ctx.createLinearGradient(Math.min(...xs), 0, Math.max(...xs), 0)
  g.addColorStop(0, theme.from)
  g.addColorStop(0.5, theme.via)
  g.addColorStop(1, theme.to)
  return g
}

/** Karoserija: zadnja strana u gradijentu, krov svetliji, bok tamniji. */
function bodyPaint(ctx, theme) {
  const gradient = paintGradient(ctx, theme)
  return {
    rear: gradient,
    top: [gradient, 'rgba(255, 255, 255, 0.16)'],
    side: [gradient, 'rgba(8, 8, 12, 0.42)'],
  }
}

/** Guma sa felnom: valjak sa osovinom bočno. */
function wheel(ctx, v, x, z, r, w) {
  cylinder(ctx, v, { axis: 'x', x, y: r, z, r, len: w, sides: 14 }, {
    side: (n) => shade('#2a2b31', n[1] > 0 ? -0.2 : -0.55),
    cap: TIRE,
  })
  // Felna na spoljnoj strani (vidi se kad je točak sa strane kamere).
  if (x === 0) return
  const outer = x + Math.sign(x) * (w / 2 + 0.002)
  if (Math.sign(v.cam[0] - outer) === Math.sign(x)) {
    const [cx, cy] = v.p(outer, r, z)
    const s = v.scale(z)
    ctx.fillStyle = RIM
    ctx.beginPath()
    ctx.ellipse(cx, cy, Math.max(1, r * s * 0.12), r * s * 0.45, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** Svetlo koje sija (stop svetlo): deo četvorougla zadnje strane. */
function glowPart(ctx, quad, u0, u1, w0, w1, color = TAIL) {
  ctx.save()
  ctx.shadowColor = color
  ctx.shadowBlur = 12
  quadPart(ctx, quad, u0, u1, w0, w1, color)
  ctx.restore()
}

/* ---------- osnovno vozilo (Vehicle) ---------- */

/**
 * Vehicle, koren hijerarhije: "prototip" bez karoserije. Ravna šasija sa ivicom u boji
 * proizvoda (kao nacrt), četiri izložena točka na osovinama i kocka-jezgro u gradijentu
 * logotipa, na kojoj je tablica. Izvedene klase dobijaju pravi oblik (auto, motor, kamion).
 */
function drawBase(ctx, v, look, theme, name) {
  const W = look.width
  const L = look.length
  const r = look.wheel / 2
  const ww = look.wheelW
  const lift = look.lift
  const top = lift + look.body
  const wx = W / 2 + ww * 0.1
  const rearZ = r + 0.02
  const frontZ = L - r - 0.02

  // Osovine, pa točkovi (prednji su dalji od kamere).
  for (const z of [frontZ, rearZ]) line(ctx, v, [-wx, r, z], [wx, r, z], 0.035, CHROME)
  for (const z of [frontZ, rearZ]) {
    wheel(ctx, v, -wx, z, r, ww)
    wheel(ctx, v, wx, z, r, ww)
  }

  // Šasija: tanka tamna ploča, ivice u boji proizvoda.
  const edge = Math.max(1, v.scale(0) * 0.012)
  const chassis = box(ctx, v, { x0: -W / 2 + ww * 0.6, x1: W / 2 - ww * 0.6, y0: lift, y1: top, z0: 0, z1: L }, {
    rear: DARK,
    top: [DARK, alpha(theme.accent, 0.16)],
    side: '#111114',
    stroke: alpha(theme.accent, 0.9),
    lineWidth: edge,
  })
  glowPart(ctx, chassis, 0.04, 0.2, 0.15, 0.85)
  glowPart(ctx, chassis, 0.8, 0.96, 0.15, 0.85)

  // Jezgro: kocka u gradijentu logotipa na sredini šasije, sa tablicom.
  const c = W * 0.3
  const core = box(ctx, v, { x0: -c, x1: c, y0: top, y1: top + c * 1.3, z0: L * 0.22, z1: L * 0.72 }, {
    ...bodyPaint(ctx, theme),
    stroke: 'rgba(255, 255, 255, 0.35)',
    lineWidth: edge,
  })
  plate(ctx, core, name)
}

/* ---------- automobili i kamioni ---------- */

function drawCar(ctx, v, look, theme, name) {
  const W = look.width
  const L = look.length
  const lift = look.lift
  const bodyH = look.body
  const r = look.wheel / 2
  const ww = look.wheelW
  const top = lift + bodyH
  const paint = bodyPaint(ctx, theme)
  const wx = W / 2 - ww * 0.35

  // Točkovi: prvo prednji (dalji), pa zadnji.
  const rearZ = r + 0.08
  const frontZ = L - r - 0.08
  for (const z of [frontZ, rearZ]) {
    wheel(ctx, v, -wx, z, r, ww)
    wheel(ctx, v, wx, z, r, ww)
  }

  // Visoko vešanje: tamna šasija i opruge između točkova i karoserije.
  if (lift > 0.2) {
    box(ctx, v, { x0: -W * 0.3, x1: W * 0.3, y0: r * 0.7, y1: lift, z0: 0.15, z1: L - 0.15 }, { rear: DARK, top: DARK, side: '#111114' })
    for (const z of [rearZ, frontZ]) {
      for (const side of [-1, 1]) line(ctx, v, [side * wx * 0.7, r, z], [side * W * 0.32, lift + 0.02, z], 0.035, CHROME)
    }
  }

  // Karoserija (cisterna i kamion imaju svoju podlogu).
  const body = box(ctx, v, { x0: -W / 2, x1: W / 2, y0: lift, y1: top, z0: 0, z1: L, tx0: -W * 0.48, tx1: W * 0.48, tz0: 0.03, tz1: L - 0.05 }, paint)
  quadPart(ctx, body, 0.04, 0.96, 0, 0.2, 'rgba(8, 8, 12, 0.35)') // branik
  glowPart(ctx, body, 0.05, 0.22, 0.55, 0.78)
  glowPart(ctx, body, 0.78, 0.95, 0.55, 0.78)

  // Kabina sa staklima (niska) ili kutija (Van, teretni deo kamiona).
  if (look.cabin > 0 && look.cabinH < 0.3) {
    const cw = (W * look.cabin) / 2
    const cabin = box(
      ctx,
      v,
      { x0: -cw, x1: cw, y0: top, y1: top + look.cabinH, z0: L * 0.3, z1: L * 0.8, tx0: -cw * 0.84, tx1: cw * 0.84, tz0: L * 0.42, tz1: L * 0.68 },
      { rear: [GLASS, 'rgba(160, 190, 255, 0.12)'], top: paint.top, side: [GLASS, 'rgba(160, 190, 255, 0.08)'] },
    )
    quadPart(ctx, cabin, 0.12, 0.3, 0.15, 0.85, 'rgba(255, 255, 255, 0.08)') // odsjaj na zadnjem staklu
    if (look.roofLights) {
      ctx.save()
      ctx.shadowColor = '#fff6c8'
      ctx.shadowBlur = 14
      for (let i = 0; i < 4; i++) sphere(ctx, v, [-cw * 0.6 + (i * cw * 1.2) / 3, top + look.cabinH + 0.03, L * 0.64], 0.035, '#fff6c8')
      ctx.restore()
    }
    if (look.number) roofNumber(ctx, v, top + look.cabinH, L * 0.55, cw * 0.5)
  } else if (look.cabin > 0) {
    const cw = (W * look.cabin) / 2
    const end = look.cargo ? L * 0.66 : L * 0.9
    if (look.cargo) cab(ctx, v, look, theme, top, end) // kabina je dalje od kamere, crta se pre tereta
    const cargo = box(ctx, v, { x0: -cw, x1: cw, y0: top, y1: top + look.cabinH, z0: 0.02, z1: end }, paint)
    quadPart(ctx, cargo, 0, 1, 0, 1, 'rgba(8, 8, 12, 0.3)')
    quadPart(ctx, cargo, 0.49, 0.51, 0, 1, alpha(theme.fg, 0.3)) // dvoja vrata
    quadPart(ctx, cargo, 0.1, 0.46, 0.62, 0.9, look.cargo ? 'rgba(8, 8, 12, 0.35)' : GLASS)
    quadPart(ctx, cargo, 0.54, 0.9, 0.62, 0.9, look.cargo ? 'rgba(8, 8, 12, 0.35)' : GLASS)
  }

  // Cisterna (Tanker): metalni valjak, pa kabina napred.
  if (look.tank) {
    const tr = W * 0.42
    const end = L * 0.68
    cab(ctx, v, look, theme, top, end + 0.04)
    cylinder(ctx, v, { axis: 'z', x: 0, y: top + tr * 0.92, z: 0.02, r: tr, len: end, sides: 18 }, {
      side: (n) => shade('#9da0a8', n[1] * 0.55 + n[0] * 0.15),
      cap: (pts) => {
        const xs = pts.map((p) => p[0])
        const ys = pts.map((p) => p[1])
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2
        const cy = (Math.min(...ys) + Math.max(...ys)) / 2
        const rr = (Math.max(...xs) - Math.min(...xs)) / 2
        const g = ctx.createRadialGradient(cx - rr * 0.3, cy - rr * 0.3, rr * 0.1, cx, cy, rr)
        g.addColorStop(0, '#f1f2f4')
        g.addColorStop(0.6, '#9da0a8')
        g.addColorStop(1, '#4b4e55')
        return g
      },
    })
    // Prsten u boji proizvoda na zadnjem poklopcu.
    const [cx, cy] = v.p(0, top + tr * 0.92, 0.02)
    ctx.strokeStyle = theme.via
    ctx.lineWidth = Math.max(2, tr * v.scale(0) * 0.12)
    ctx.beginPath()
    ctx.arc(cx, cy, tr * v.scale(0) * 0.8, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Rol-bar (DuneBuggy): otvoren ram i kaciga vozača.
  if (look.cage) {
    const h = top + 0.32
    sphere(ctx, v, [0, top + 0.13, L * 0.5], 0.08, helmetFill(ctx, theme))
    for (const side of [-1, 1]) {
      line(ctx, v, [side * W * 0.36, top, L * 0.3], [side * W * 0.27, h, L * 0.38], 0.03, alpha(theme.fg, 0.8))
      line(ctx, v, [side * W * 0.27, h, L * 0.38], [side * W * 0.27, h, L * 0.62], 0.03, alpha(theme.fg, 0.8))
      line(ctx, v, [side * W * 0.27, h, L * 0.62], [side * W * 0.36, top, L * 0.78], 0.03, alpha(theme.fg, 0.8))
    }
    line(ctx, v, [-W * 0.27, h, L * 0.38], [W * 0.27, h, L * 0.38], 0.03, alpha(theme.fg, 0.8))
  }

  // Rezervni točak na zadnjim vratima (OffRoadCar).
  if (look.spare) {
    const sr = bodyH * 0.62
    cylinder(ctx, v, { axis: 'z', x: 0, y: top + sr * 0.3, z: -0.1, r: sr, len: 0.1, sides: 14 }, {
      side: (n) => shade('#2a2b31', n[1] > 0 ? -0.2 : -0.5),
      cap: TIRE,
    })
    const [cx, cy] = v.p(0, top + sr * 0.3, -0.1)
    ctx.strokeStyle = alpha(theme.fg, 0.45)
    ctx.lineWidth = Math.max(1, sr * v.scale(-0.1) * 0.16)
    ctx.beginPath()
    ctx.arc(cx, cy, sr * v.scale(-0.1) * 0.5, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Krilo (RaceCar, DragRacer).
  if (look.spoiler) {
    const y = top + look.cabinH + 0.05
    for (const side of [-1, 1]) box(ctx, v, { x0: side * W * 0.3 - 0.015, x1: side * W * 0.3 + 0.015, y0: top, y1: y, z0: 0.06, z1: 0.12 }, { rear: DARK, top: DARK, side: DARK })
    box(ctx, v, { x0: -W * 0.53, x1: W * 0.53, y0: y, y1: y + 0.035, z0: 0.0, z1: 0.2 }, { rear: theme.to, top: shade(theme.to, 0.2), side: shade(theme.to, -0.4) })
  }

  // Tablica sa imenom klase.
  plate(ctx, body, name)
}

/** Kabina kamiona ispred tereta ili cisterne. */
function cab(ctx, v, look, theme, top, start) {
  const W = look.width
  const L = look.length
  const h = Math.max(0.3, look.cabinH * 0.85)
  box(ctx, v, { x0: -W * 0.46, x1: W * 0.46, y0: top, y1: top + h, z0: start, z1: L - 0.02, tz1: L - 0.12 }, {
    rear: shade(theme.via, -0.35),
    top: [paintGradient(ctx, theme), 'rgba(255, 255, 255, 0.12)'],
    side: [GLASS, 'rgba(160, 190, 255, 0.08)'],
  })
}

/** Startni broj na krovu (RaceCar, RallyCar): vidi se odozgo. */
function roofNumber(ctx, v, y, z, r) {
  const [cx, cy] = v.p(0, y + 0.002, z)
  const rx = r * v.scale(z)
  const [, top] = v.p(0, y, z + r)
  const ry = Math.max(1, cy - top)
  ctx.fillStyle = '#f1f2f4'
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(1, ry / rx)
  drawText(ctx, '01', 0, 0, rx * 1.1, { weight: 700, color: '#0e0e11' })
  ctx.restore()
}

/** Tablica sa imenom klase na zadnjoj strani karoserije. */
function plate(ctx, quad, text) {
  const [x0, y0] = onQuad(quad, 0.33, 0.24)
  const [x1, y1] = onQuad(quad, 0.67, 0.52)
  const w = x1 - x0
  const h = y0 - y1
  if (h < 5) return
  ctx.fillStyle = alpha('#0e0e11', 0.88)
  ctx.beginPath()
  ctx.roundRect(x0, y1, w, h, h * 0.2)
  ctx.fill()
  drawText(ctx, text, (x0 + x1) / 2, (y0 + y1) / 2 + 0.5, h * 0.72, { weight: 700, color: CODE_COLORS.type, maxWidth: w * 0.9 })
}

function helmetFill(ctx, theme) {
  return (x, y, r) => {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.05, x, y, r)
    g.addColorStop(0, 'rgba(255, 255, 255, 0.95)')
    g.addColorStop(0.2, theme.from)
    g.addColorStop(1, shade(theme.from, -0.55))
    return g
  }
}

/* ---------- dvotočkaši ---------- */

/*
 * Motor (i bicikl) otpozadi i odozgo: zadnja guma, rep sa stop svetlom, sedište,
 * rezervoar, auspusi sa strane, vozač nagnut napred sa rukama na upravljaču i kaciga.
 * look.engine: motor (blok, rezervoar, auspusi); look.fairing: sportska oplata;
 * look.bars: visok volan (chopper); look.stand: vozač stoji (Bmx).
 */
function drawBike(ctx, v, look, theme) {
  const L = look.length
  const r = look.wheel / 2
  const tw = look.wheelW
  const bar = look.width / 2 // pola širine upravljača
  const paint = bodyPaint(ctx, theme)
  const engine = look.engine
  const seatY = look.seat ?? 0.42
  const barY = look.bars ? seatY + 0.48 : seatY + (look.fairing ? 0.14 : 0.22)
  const barZ = L - r - 0.1

  // Prednji točak i viljuška.
  wheel(ctx, v, 0, L - r, r, tw)
  for (const side of [-1, 1]) line(ctx, v, [side * 0.05, r, L - r], [side * 0.06, barY - 0.04, barZ], 0.028, CHROME)

  // Sportska oplata napred (SuperBike), sa tamnim vetrobranom.
  if (look.fairing) {
    box(ctx, v, { x0: -0.15, x1: 0.15, y0: seatY - 0.16, y1: seatY + 0.14, z0: L * 0.66, z1: L - 0.08, tx0: -0.09, tx1: 0.09, tz0: L * 0.74 }, paint)
    box(ctx, v, { x0: -0.09, x1: 0.09, y0: seatY + 0.14, y1: seatY + 0.24, z0: L * 0.74, z1: L * 0.8, tz0: L * 0.8 }, { rear: [GLASS, 'rgba(160, 190, 255, 0.15)'], top: GLASS, side: GLASS })
  }

  // Upravljač (iza vozača, pa se crta pre njega) sa gumama ručki.
  line(ctx, v, [-bar, barY, barZ], [bar, barY, barZ], 0.028, CHROME)
  for (const side of [-1, 1]) line(ctx, v, [side * bar, barY, barZ], [side * (bar - 0.07), barY, barZ], 0.05, DARK)

  if (engine) {
    // Blok motora, rezervoar u gradijentu logotipa, auspusi sa obe strane.
    box(ctx, v, { x0: -0.12, x1: 0.12, y0: r * 0.55, y1: seatY - 0.08, z0: L * 0.32, z1: L * 0.7 }, { rear: '#30323a', top: '#3a3d44', side: '#24262b' })
    if (!look.fairing) {
      box(ctx, v, { x0: -0.13, x1: 0.13, y0: seatY - 0.08, y1: seatY + 0.06, z0: L * 0.5, z1: L * 0.78, tx0: -0.09, tx1: 0.09, tz0: L * 0.53 }, paint)
    }
    for (const side of [-1, 1]) {
      cylinder(ctx, v, { axis: 'z', x: side * 0.15, y: r * 0.72, z: -0.04, r: 0.034, len: L * 0.5, sides: 10 }, {
        side: (n) => shade('#8a8d95', n[1] * 0.35 - 0.15),
        cap: '#0e0e11',
      })
    }
  } else {
    // Ram bicikla: cevi od zadnje do prednje osovine i do sedišta.
    const frame = alpha(theme.via, 0.95)
    line(ctx, v, [0, r, r], [0, seatY - 0.02, L * 0.38], 0.03, frame)
    line(ctx, v, [0, r, r], [0, r + 0.02, L * 0.5], 0.03, frame)
    line(ctx, v, [0, r + 0.02, L * 0.5], [0, barY - 0.08, barZ - 0.04], 0.035, frame)
    line(ctx, v, [0, seatY - 0.02, L * 0.38], [0, barY - 0.1, barZ - 0.04], 0.03, frame)
  }

  // Zadnji točak (širi kod motora), blatobran i rep sa stop svetlom.
  wheel(ctx, v, 0, r, r, engine ? tw * 1.5 : tw)
  if (engine) {
    box(ctx, v, { x0: -0.075, x1: 0.075, y0: r * 1.55, y1: r * 1.75, z0: -0.02, z1: L * 0.3 }, { rear: DARK, top: '#2e3036', side: '#141418', round: 0.02 })
    const tail = box(
      ctx,
      v,
      { x0: -0.1, x1: 0.1, y0: r + 0.05, y1: seatY + (look.fairing ? 0.08 : 0), z0: -0.06, z1: L * 0.32, tx0: look.fairing ? -0.05 : -0.09, tx1: look.fairing ? 0.05 : 0.09, tz0: look.fairing ? 0.04 : -0.04 },
      paint,
    )
    glowPart(ctx, tail, 0.12, 0.88, 0.62, 0.86)
    quadPart(ctx, tail, 0.32, 0.68, 0.12, 0.4, alpha('#0e0e11', 0.85)) // mesto za tablicu
  }

  // Sedište.
  box(ctx, v, { x0: -0.11, x1: 0.11, y0: seatY - 0.04, y1: seatY + 0.02, z0: L * 0.16, z1: L * 0.52, tx0: -0.1, tx1: 0.1 }, { rear: DARK, top: '#2e3036', side: '#141418', round: 0.03 })

  // Vozač: noge uz rezervoar, torzo nagnut napred, ruke do upravljača, kaciga.
  const lean = look.fairing ? 0.3 : look.bars ? 0.02 : look.stand ? 0.24 : 0.2
  const hip = look.stand ? seatY + 0.2 : seatY + 0.02
  const torso = look.fairing ? 0.24 : look.bars ? 0.34 : 0.29
  const hipZ = L * 0.36
  const shoulderZ = hipZ + lean
  const shoulderY = hip + torso
  for (const side of [-1, 1]) {
    if (look.stand) {
      line(ctx, v, [side * 0.08, hip, hipZ], [side * 0.11, r + 0.04, L * 0.46], 0.06, JACKET)
    } else {
      box(ctx, v, { x0: side > 0 ? 0.08 : -0.15, x1: side > 0 ? 0.15 : -0.08, y0: seatY - 0.16, y1: seatY + 0.04, z0: L * 0.34, z1: L * 0.6, tz0: L * 0.4 }, { rear: '#24262c', top: '#2e3036', side: '#1a1b20', round: 0.04 })
    }
  }
  // Ruke: od ramena napred do ručki (iza leđa, pa pre torza).
  for (const side of [-1, 1]) {
    line(ctx, v, [side * 0.12, shoulderY - 0.04, shoulderZ + 0.02], [side * (bar - 0.05), barY + 0.02, barZ], 0.07, JACKET)
  }
  // Leđa u kožnoj jakni: uži struk, šira ramena, zaobljeni uglovi, pruga u bojama logotipa.
  const back = box(
    ctx,
    v,
    { x0: -0.085, x1: 0.085, y0: hip, y1: shoulderY, z0: hipZ - 0.06, z1: hipZ + 0.08, tx0: -0.13, tx1: 0.13, tz0: shoulderZ - 0.07, tz1: shoulderZ + 0.05 },
    { rear: JACKET, top: '#42454e', side: '#24262c', round: 0.07 },
  )
  quadPart(ctx, back, 0.46, 0.54, 0.08, 0.9, alpha(theme.via, 0.9))
  quadPart(ctx, back, 0.08, 0.92, 0.82, 0.9, alpha(theme.to, 0.75))
  // Rameni štitnici.
  for (const side of [-1, 1]) sphere(ctx, v, [side * 0.13, shoulderY - 0.02, shoulderZ - 0.03], 0.045, '#42454e')
  const helmet = sphere(ctx, v, [0, shoulderY + 0.085, shoulderZ + 0.02], 0.088, helmetFill(ctx, theme))
  // Bela pruga preko kacige, od temena ka potiljku.
  ctx.save()
  ctx.beginPath()
  ctx.arc(helmet.x, helmet.y, helmet.r, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)'
  ctx.fillRect(helmet.x - helmet.r * 0.13, helmet.y - helmet.r, helmet.r * 0.26, helmet.r * 2)
  ctx.restore()
}

/**
 * Crta vozilo. `P` je projekcija renderer-a, (x, y, z) položaj zadnjeg branika na
 * stazi, `pop` (0..1) animacija promene klase (vozilo naraste pa se slegne), `tilt`
 * naginjanje pri promeni trake.
 */
export function drawVehicle(ctx, P, { look, name, x, y, z, tilt, bob, theme, pop = 0 }) {
  // Senka i neon na tlu ispod vozila (u letu ostaje na tlu i bledi).
  const ground = createView(P, x, 0, z)
  const [gx, gy] = ground.p(0, 0, look.length * 0.45)
  const [, gFar] = ground.p(0, 0, look.length + 0.2)
  const gw = Math.max(look.width, 0.42) * 0.85 * ground.scale(look.length * 0.45)
  const shadowAlpha = Math.max(0, 1 - y / 6)
  if (shadowAlpha > 0.02) {
    const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, gw)
    glow.addColorStop(0, alpha(theme.accent, 0.5 * shadowAlpha))
    glow.addColorStop(0.6, alpha('#000000', 0.35 * shadowAlpha))
    glow.addColorStop(1, alpha(theme.accent, 0))
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.ellipse(gx, gy, gw, Math.max(4, (gy - gFar) * 0.9), 0, 0, Math.PI * 2)
    ctx.fill()
  }

  const v = createView(P, x, y + bob, z)
  const [ax, ay] = v.p(0, 0, 0)
  ctx.save()
  ctx.translate(ax, ay)
  ctx.rotate(tilt)
  const scale = 1 + pop * 0.22
  ctx.scale(scale, scale)
  ctx.translate(-ax, -ay)
  if (look.family === 'bike') drawBike(ctx, v, look, theme)
  else if (look.family === 'base') drawBase(ctx, v, look, theme, name)
  else drawCar(ctx, v, look, theme, name)
  ctx.restore()
}
