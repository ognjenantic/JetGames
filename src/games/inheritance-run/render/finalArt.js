/*
 * Crtanje završne faze na stazi: rampa i oznake daljine (LAUNCH) i kocke-prepreke (OBSTACLES).
 * Koristi projekciju renderer-a (`P`: depthOf, sxOf, syOf, f, konstante kamere), pa ne
 * zna ništa o veličini canvasa. Samo čita view, ne menja stanje igre.
 */

import { box, createView, shade } from './solid.js'
import { MONO, drawText } from './text.js'

export const CUBE = 0.82 // ivica kocke-prepreke (jedinice staze)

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

  if (view.final.mode === 'approach') {
    ctx.save()
    ctx.shadowColor = theme.accent
    ctx.shadowBlur = 16
    drawText(ctx, 'LAUNCH', P.sxOf(0, d1), P.syOf(ramp.height + 0.5, d1), (0.42 * P.f) / d1, { weight: 700, baseline: 'bottom', color: theme.accent })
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
    drawText(ctx, `${m} m`, P.sxOf(-P.ROAD_HALF - 0.15, d), y, ((major ? 0.4 : 0.28) * P.f) / d, {
      weight: major ? 700 : 500,
      align: 'right',
      baseline: 'bottom',
      color: major ? theme.accent : alpha(theme.fg, 0.6),
    })
    ctx.restore()
  }
}

/**
 * Prepreka: 3D kocka (C# izuzetak) u traci. Na strani okrenutoj vozilu je ime izuzetka
 * i koliko HP-a odnosi. `target` (0..1): kocka koju će vozilo probiti (u njegovoj traci,
 * u sledećem zidu) jače sija.
 */
export function drawCube(ctx, P, obstacle, z, theme, { target = 0, fade = 1 } = {}) {
  const half = CUBE / 2
  const v = createView(P, obstacle.lane, 0, z)
  // Jači izuzetak je tamniji i crveniji.
  const heat = Math.min(1, (obstacle.type.damage - 2) / 4)
  const face = shade(theme.danger, -0.55 + heat * 0.25)
  ctx.save()
  ctx.globalAlpha = fade
  // Sjaj (shadowBlur) samo na kocki koju će vozilo probiti: na ostalim (~20 u kadru, po
  // 3 strane i ivica) je najskuplji deo crtanja i obara frejmove na telefonu.
  if (target) {
    ctx.shadowColor = theme.danger
    ctx.shadowBlur = 24
  }
  const quad = box(ctx, v, { x0: -half, x1: half, y0: 0, y1: CUBE, z0: 0, z1: CUBE }, {
    rear: [face, alpha(theme.danger, 0.12 + target * 0.18)],
    top: shade(theme.danger, -0.25 + heat * 0.2),
    side: shade(theme.danger, -0.72),
    stroke: alpha(theme.danger, 0.75 + target * 0.25),
    lineWidth: Math.max(1, v.scale(0) * (0.012 + target * 0.012)),
  })
  ctx.shadowBlur = 0

  // Ime izuzetka u dva reda (daleka kocka je presitna za čitanje: samo telo). ("NullReference" / "Exception") i šteta.
  const w = quad.br[0] - quad.bl[0]
  const cx = (quad.bl[0] + quad.br[0]) / 2
  const top = quad.tl[1]
  const size = w * 0.2
  if (size < 4) {
    ctx.restore()
    return
  }
  drawText(ctx, obstacle.type.id.replace(/Exception$/, ''), cx, top + w * 0.3, size, { weight: 700, color: '#ffd7dc', maxWidth: w * 0.88 })
  drawText(ctx, 'Exception', cx, top + w * 0.48, size * 0.7, { weight: 500, color: alpha(theme.fg, 0.6), maxWidth: w * 0.8 })
  drawText(ctx, `−${obstacle.type.damage} HP`, cx, top + w * 0.76, size * 1.15, { weight: 700, color: target ? '#ffffff' : '#ff9aa6', maxWidth: w * 0.8 })
  ctx.restore()
}

/** Komad razbijene kocke (renderer ih vodi kao čestice u svetu). */
export function drawShard(ctx, P, shard, z, theme) {
  const half = shard.size / 2
  const v = createView(P, shard.x, shard.y, z)
  ctx.globalAlpha = Math.min(1, shard.life * 2)
  box(ctx, v, { x0: -half, x1: half, y0: -half, y1: half, z0: -half, z1: half }, {
    rear: shade(theme.danger, shard.tone),
    top: shade(theme.danger, shard.tone + 0.25),
    side: shade(theme.danger, shard.tone - 0.3),
  })
  ctx.globalAlpha = 1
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
    const barW = w - pad * 2 - 30 * scale - 78 * scale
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
