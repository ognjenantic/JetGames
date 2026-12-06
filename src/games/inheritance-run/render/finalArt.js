/*
 * Crtanje staze sa preprekama: kocke-prepreke (C# izuzeci), pickup-ovi u rupama zidova i HUD.
 * Koristi projekciju renderer-a (`P`: depthOf, sxOf, syOf, f, konstante kamere), pa ne
 * zna ništa o veličini canvasa. Samo čita view, ne menja stanje igre.
 */

import { box, createView, shade, sphere } from './solid.js'
import { CODE_COLORS } from './syntax.js'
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

/**
 * Prepreka: 3D kocka (C# izuzetak) u traci. Na strani okrenutoj vozilu je ime izuzetka
 * i koliko HP-a odnosi. `target` (0..1): kocka u koju će vozilo udariti ako ne skrene
 * (u njegovoj traci, u sledećem zidu) jače sija.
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

/**
 * Power-up u rupi zida: lebdeća kugla koja se okreće i poskakuje, iznad nje kod
 * (`GC.Collect()`, `try { }`, `Parallel.For()`, `Thread.Sleep()`) i efekat. Boje iz C# teme:
 * lečenje tirkizna (metoda), štit plava (ključna reč), 2x roze (broj), usporenje (string).
 */
const PICKUP_COLORS = { heal: CODE_COLORS.method, shield: CODE_COLORS.keyword, double: CODE_COLORS.number, slow: CODE_COLORS.string }
export const pickupColor = (pickup) => PICKUP_COLORS[pickup.id] ?? CODE_COLORS.method

export function drawPickup(ctx, P, obstacle, z, { elapsed = 0, fade = 1, glow = true } = {}) {
  const color = pickupColor(obstacle.pickup)
  const hover = 0.55 + Math.sin(elapsed * 4 + obstacle.id) * 0.08
  const v = createView(P, obstacle.lane, hover, z + CUBE / 2)
  const r = 0.26
  ctx.save()
  ctx.globalAlpha = fade
  if (glow) {
    ctx.shadowColor = color
    ctx.shadowBlur = 18
  }
  sphere(ctx, v, [0, 0, 0], r, color)
  ctx.shadowBlur = 0
  // Prsten oko kugle (okreće se): elipsa čija širina diše.
  const [cx, cy] = v.p(0, 0, 0)
  const px = v.scale(0)
  ctx.strokeStyle = alpha('#ffffff', 0.7)
  ctx.lineWidth = Math.max(1, px * 0.025)
  ctx.beginPath()
  ctx.ellipse(cx, cy, px * r * 1.6 * Math.abs(Math.cos(elapsed * 3)) + 1, px * r * 0.45, 0, 0, Math.PI * 2)
  ctx.stroke()
  const size = px * 0.2
  if (size >= 5) {
    drawText(ctx, obstacle.pickup.code, cx, cy - px * 0.62, size, { code: true, color: '#ffffff', maxWidth: px * 1.1 })
    drawText(ctx, obstacle.pickup.hint, cx, cy - px * 0.42, size * 0.8, { weight: 700, color, maxWidth: px * 1.1 })
  }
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

/** Visina HUD-a staze (px), da pregled na nebu (telefon uspravno) stane ispod njega. */
export const hudHeight = (width) => {
  const scale = hudScale(width)
  return 14 * scale * 1.4 + 18 * scale * 6 // naslov + 5 redova
}
const hudScale = (width) => Math.max(0.75, Math.min(1.2, width / 900))

/**
 * HUD staze gore levo na tabli, kao mali Debug "Watches" panel: HP traka, pređeni put,
 * brzina (i množilac poena od brzine), čisti prolazi zaredom i aktivni power-upovi.
 */
export function drawFinalHud(ctx, view, theme, width, refSpeed) {
  const final = view.final
  if (!final) return
  const scale = hudScale(width)
  const pad = 14 * scale
  const lineH = 18 * scale
  const w = 220 * scale
  const h = hudHeight(width)
  const x = 16 * scale
  const y = 16 * scale

  ctx.save()
  roundRect(ctx, x, y, w, h, 8 * scale)
  ctx.fillStyle = alpha(theme.panel, 0.82)
  ctx.fill()
  ctx.strokeStyle = alpha(final.mode === 'wrecked' ? theme.danger : theme.accent, 0.45)
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.textBaseline = 'middle'
  ctx.font = `600 ${Math.round(11 * scale)}px ${MONO}`
  ctx.fillStyle = theme.accent
  ctx.textAlign = 'left'
  let ty = y + pad * 0.7 + lineH / 2
  ctx.fillText('vehicle.Run()', x + pad, ty)

  const row = (label, value, color = theme.fg, labelColor = theme.muted) => {
    ty += lineH
    ctx.font = `${Math.round(12 * scale)}px ${MONO}`
    ctx.textAlign = 'left'
    ctx.fillStyle = labelColor
    ctx.fillText(label, x + pad, ty)
    ctx.textAlign = 'right'
    ctx.fillStyle = color
    ctx.fillText(value, x + w - pad, ty)
  }

  ty += lineH
  ctx.font = `${Math.round(12 * scale)}px ${MONO}`
  ctx.textAlign = 'left'
  ctx.fillStyle = theme.muted
  ctx.fillText('HP', x + pad, ty)
  const barX = x + pad + 30 * scale
  const barW = w - pad * 2 - 30 * scale - 62 * scale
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

  row('distance', `${final.meters} m`, theme.accent)
  row('speed', `${Math.round(final.speed)} · x${(Math.round((final.speed / refSpeed) * 10) / 10).toFixed(1)}`)
  row('clean', final.streak > 0 ? `${final.streak} · x${final.multiplier}` : '—', final.streak > 0 ? theme.via : theme.muted)
  // Aktivni power-upovi u jednom redu (najviše dva sa vremenom i štit).
  const active = [
    final.shield && { text: 'try', color: PICKUP_COLORS.shield },
    final.double > 0 && { text: `2x ${Math.ceil(final.double)}s`, color: PICKUP_COLORS.double },
    final.slow > 0 && { text: `sleep ${Math.ceil(final.slow)}s`, color: PICKUP_COLORS.slow },
  ].filter(Boolean)
  ty += lineH
  ctx.font = `${Math.round(12 * scale)}px ${MONO}`
  ctx.textAlign = 'left'
  ctx.fillStyle = theme.muted
  ctx.fillText('power', x + pad, ty)
  ctx.textAlign = 'right'
  if (active.length === 0) {
    ctx.fillText('—', x + w - pad, ty)
  } else {
    let right = x + w - pad
    for (const item of [...active].reverse()) {
      ctx.fillStyle = item.color
      ctx.fillText(item.text, right, ty)
      right -= ctx.measureText(item.text).width + 8 * scale
    }
  }
  ctx.restore()
}
