/*
 * Crtanje završne faze na stazi: rampa i oznake daljine (LAUNCH) i prepreke (OBSTACLES).
 * Koristi projekciju renderer-a (`P`: depthOf, sxOf, syOf, f, konstante kamere), pa ne
 * zna ništa o veličini canvasa. Samo čita view, ne menja stanje igre.
 */

const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace'
const BOX = { half: 0.38, height: 0.62, depth: 0.5 } // prepreka (jedinice staze)

function rgb(hex6) {
  const value = parseInt(hex6.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}
const alpha = (hex6, a) => {
  const [r, g, b] = rgb(hex6)
  return `rgba(${r}, ${g}, ${b}, ${a})`
}
const clamp01 = (v) => Math.min(1, Math.max(0, v))

/** Rampa preko cele staze: površina koja se penje od tla do vrha, sa šarama upozorenja. */
export function drawRamp(ctx, P, view, theme) {
  const { ramp } = view.final
  const near = -P.CAM_BACK + P.NEAR
  const z1 = ramp.end - view.distance
  if (z1 < near) return
  const z0raw = ramp.start - view.distance
  const z0 = Math.max(z0raw, near)
  if (z0 > P.FAR) return
  const h0 = ((z0 - z0raw) / (z1 - z0raw)) * ramp.height
  const d0 = P.depthOf(z0)
  const d1 = P.depthOf(z1)
  const w = P.ROAD_HALF * 0.96

  const corners = [
    [P.sxOf(-w, d0), P.syOf(h0, d0)],
    [P.sxOf(-w, d1), P.syOf(ramp.height, d1)],
    [P.sxOf(w, d1), P.syOf(ramp.height, d1)],
    [P.sxOf(w, d0), P.syOf(h0, d0)],
  ]
  ctx.save()
  ctx.beginPath()
  corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
  const surface = ctx.createLinearGradient(0, corners[1][1], 0, corners[0][1])
  surface.addColorStop(0, alpha(theme.via, 0.55))
  surface.addColorStop(1, alpha(theme.panel, 0.95))
  ctx.fillStyle = surface
  ctx.fill()
  ctx.clip()

  // Poprečne šare na površini rampe (pomeraju se sa vožnjom, jer su deo rampe).
  ctx.strokeStyle = alpha(theme.accent, 0.5)
  for (let k = 1; k < 8; k++) {
    const t = k / 8
    const z = z0raw + (z1 - z0raw) * t
    if (z < near) continue
    const d = P.depthOf(z)
    const y = P.syOf(ramp.height * t, d)
    ctx.lineWidth = Math.max(1, (0.05 * P.f) / d)
    ctx.beginPath()
    ctx.moveTo(P.sxOf(-w, d), y)
    ctx.lineTo(P.sxOf(w, d), y)
    ctx.stroke()
  }
  ctx.restore()

  // Neon ivice i vrh rampe.
  ctx.save()
  ctx.shadowColor = theme.accent
  ctx.shadowBlur = 14
  ctx.strokeStyle = theme.accent
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(...corners[0])
  ctx.lineTo(...corners[1])
  ctx.lineTo(...corners[2])
  ctx.lineTo(...corners[3])
  ctx.stroke()
  ctx.restore()

  const size = Math.round((0.32 * P.f) / d1)
  if (size >= 8 && view.final.mode === 'approach') {
    ctx.save()
    ctx.font = `700 ${size}px ${MONO}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.shadowColor = theme.accent
    ctx.shadowBlur = 16
    ctx.fillStyle = theme.accent
    ctx.fillText('LAUNCH', P.sxOf(0, d1), P.syOf(ramp.height + 0.5, d1))
    ctx.restore()
  }
}

/** Oznake daljine posle rampe: linija preko staze i broj metara (svakih 50 m jače). */
export function drawMarkers(ctx, P, view, theme) {
  const { takeoffZ, markerEvery } = view.final
  const near = -P.CAM_BACK + P.NEAR
  for (let m = markerEvery; m <= 600; m += markerEvery) {
    const z = takeoffZ + m - view.distance
    if (z < near) continue
    if (z > P.FAR) break
    const d = P.depthOf(z)
    const major = m % 50 === 0
    const y = P.syOf(0, d)
    const fade = clamp01((P.FAR - z) / 30)
    ctx.save()
    ctx.globalAlpha = fade
    ctx.strokeStyle = major ? theme.accent : alpha(theme.fg, 0.35)
    ctx.lineWidth = major ? 2 : 1
    ctx.beginPath()
    ctx.moveTo(P.sxOf(-P.ROAD_HALF, d), y)
    ctx.lineTo(P.sxOf(P.ROAD_HALF, d), y)
    ctx.stroke()
    const size = Math.round(((major ? 0.34 : 0.22) * P.f) / d)
    if (size >= 7) {
      ctx.font = `${major ? 700 : 500} ${size}px ${MONO}`
      ctx.textAlign = 'right'
      ctx.textBaseline = 'bottom'
      ctx.fillStyle = major ? theme.accent : alpha(theme.fg, 0.6)
      ctx.fillText(`${m} m`, P.sxOf(-P.ROAD_HALF - 0.15, d), y)
    }
    ctx.restore()
  }
}

/**
 * Prepreka: kutija sa imenom izuzetka (prednja strana + gornja ploha). `warn` (0..1)
 * je upozorenje kad je prepreka blizu, u traci vozila.
 */
export function drawObstacle(ctx, P, obstacle, z, theme, { warn = 0, fade = 1 } = {}) {
  const d = P.depthOf(z)
  const dBack = P.depthOf(z + BOX.depth)
  const x0 = P.sxOf(obstacle.lane - BOX.half, d)
  const x1 = P.sxOf(obstacle.lane + BOX.half, d)
  const yTop = P.syOf(BOX.height, d)
  const yBottom = P.syOf(0, d)
  const s = P.f / d

  ctx.save()
  ctx.globalAlpha = fade

  // Gornja ploha (vidi se odozgo, jer je kamera iznad).
  ctx.fillStyle = alpha(theme.danger, 0.35)
  ctx.beginPath()
  ctx.moveTo(x0, yTop)
  ctx.lineTo(P.sxOf(obstacle.lane - BOX.half, dBack), P.syOf(BOX.height, dBack))
  ctx.lineTo(P.sxOf(obstacle.lane + BOX.half, dBack), P.syOf(BOX.height, dBack))
  ctx.lineTo(x1, yTop)
  ctx.closePath()
  ctx.fill()

  // Prednja strana.
  const front = ctx.createLinearGradient(0, yTop, 0, yBottom)
  front.addColorStop(0, alpha(theme.danger, 0.4))
  front.addColorStop(1, alpha(theme.panel, 0.96))
  ctx.fillStyle = front
  ctx.shadowColor = theme.danger
  ctx.shadowBlur = 8 + warn * 18
  ctx.fillRect(x0, yTop, x1 - x0, yBottom - yTop)
  ctx.shadowBlur = 0
  ctx.strokeStyle = alpha(theme.danger, 0.7 + warn * 0.3)
  ctx.lineWidth = Math.max(1, s * (0.012 + warn * 0.012))
  ctx.strokeRect(x0, yTop, x1 - x0, yBottom - yTop)

  // Ime izuzetka u dva reda ("NullReference" / "Exception"), smanjeno da stane.
  const name = obstacle.type.id.replace(/Exception$/, '')
  const size = Math.round(0.12 * s)
  if (size >= 6) {
    const maxWidth = (x1 - x0) * 0.9
    ctx.font = `700 ${size}px ${MONO}`
    const natural = ctx.measureText(name).width
    const fit = natural > maxWidth ? Math.floor((size * maxWidth) / natural) : size
    ctx.font = `700 ${fit}px ${MONO}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffd7dc'
    const cx = (x0 + x1) / 2
    const cy = (yTop + yBottom) / 2
    ctx.fillText(name, cx, cy - fit * 0.45)
    ctx.font = `${Math.max(5, Math.round(fit * 0.8))}px ${MONO}`
    ctx.fillStyle = alpha(theme.fg, 0.6)
    ctx.fillText('Exception', cx, cy + fit * 0.7)
  }
  ctx.restore()
}

/** Zaobljen pravougaonik (putanja). */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/**
 * HUD završne faze gore levo na tabli, kao mali Debug "Watches" panel:
 * LAUNCH: daljina, visina i preostali boost-ovi; OBSTACLES: HP traka i napredak staze.
 */
export function drawFinalHud(ctx, view, theme, width) {
  const final = view.final
  if (!final) return
  const scale = Math.max(0.75, Math.min(1.2, width / 900))
  const pad = 14 * scale
  const lineH = 18 * scale
  const w = 220 * scale
  const rows = final.kind === 'launch' ? 3 : 2
  const h = pad * 1.4 + lineH * (rows + 1)
  const x = 16 * scale
  const y = 16 * scale

  ctx.save()
  roundRect(ctx, x, y, w, h, 8 * scale)
  ctx.fillStyle = alpha(theme.panel, 0.82)
  ctx.fill()
  ctx.strokeStyle = alpha(final.kind === 'obstacles' && final.mode === 'wrecked' ? theme.danger : theme.accent, 0.45)
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.textBaseline = 'middle'
  ctx.font = `600 ${Math.round(11 * scale)}px ${MONO}`
  ctx.fillStyle = theme.accent
  ctx.textAlign = 'left'
  const title = final.kind === 'launch' ? 'vehicle.Launch()' : 'vehicle.Obstacles()'
  let ty = y + pad * 0.7 + lineH / 2
  ctx.fillText(title, x + pad, ty)

  const row = (label, value, color = theme.fg) => {
    ty += lineH
    ctx.font = `${Math.round(12 * scale)}px ${MONO}`
    ctx.textAlign = 'left'
    ctx.fillStyle = theme.muted
    ctx.fillText(label, x + pad, ty)
    ctx.textAlign = 'right'
    ctx.fillStyle = color
    ctx.fillText(value, x + w - pad, ty)
  }

  if (final.kind === 'launch') {
    row('distance', `${Math.max(0, final.meters).toFixed(1)} m`, theme.accent)
    row('height', `${final.height.toFixed(1)} m`)
    const boostLabel = final.mode === 'air' ? '[Space]' : ''
    row(`boost ${boostLabel}`, final.fuel > 0 ? '▮'.repeat(final.fuel) : '—', final.fuel > 0 ? theme.via : theme.muted)
  } else {
    ty += lineH
    ctx.font = `${Math.round(12 * scale)}px ${MONO}`
    ctx.textAlign = 'left'
    ctx.fillStyle = theme.muted
    ctx.fillText('HP', x + pad, ty)
    const barX = x + pad + 30 * scale
    const barW = w - pad * 2 - 30 * scale - 52 * scale
    const share = clamp01(final.hp / final.maxHp)
    roundRect(ctx, barX, ty - 3 * scale, barW, 6 * scale, 3 * scale)
    ctx.fillStyle = alpha(theme.fg, 0.12)
    ctx.fill()
    roundRect(ctx, barX, ty - 3 * scale, Math.max(0.01, barW * share), 6 * scale, 3 * scale)
    ctx.fillStyle = share > 0.35 ? theme.accent : theme.danger
    ctx.fill()
    ctx.textAlign = 'right'
    ctx.fillStyle = share > 0.35 ? theme.fg : theme.danger
    ctx.fillText(`${final.hp}/${final.maxHp}`, x + w - pad, ty)
    row('progress', `${Math.round(final.progress * 100)}%`, theme.accent)
  }
  ctx.restore()
}
