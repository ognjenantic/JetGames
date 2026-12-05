/*
 * Mala 3D tela za pseudo-3D stazu: kvadri (i zarubljeni kvadri), valjci i linije,
 * projektovani kroz kameru renderer-a (`P`: depthOf, sxOf, syOf, f, camX, camH).
 *
 * `createView(P, ox, oy, oz)` pravi lokalni koordinatni sistem tela sa početkom u
 * tački sveta (ox bočno, oy visina, oz napred od vozila). Strana tela se crta samo ako
 * gleda ka kameri (normala prema kameri), pa isti kod važi za svaki položaj kamere i
 * telo nikad ne pokaže unutrašnjost. Strane jednog konveksnog tela se ne preklapaju,
 * pa redosled unutar tela nije bitan; tela se crtaju od daljeg ka bližem.
 */

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const mean = (pts) => {
  const m = [0, 0, 0]
  for (const p of pts) for (let i = 0; i < 3; i++) m[i] += p[i] / pts.length
  return m
}

export function createView(P, ox, oy, oz) {
  const depth = (z) => Math.max(P.NEAR, P.depthOf(oz + z))
  return {
    /** Lokalna tačka (x, y, z) na ekranu: [sx, sy]. */
    p: (x, y, z) => {
      const d = depth(z)
      return [P.sxOf(ox + x, d), P.syOf(oy + y, d)]
    },
    /** Piksela po jedinici na lokalnoj dubini z. */
    scale: (z) => P.f / depth(z),
    /** Kamera u lokalnim koordinatama. */
    cam: [P.camX - ox, P.camH - oy, -P.CAM_BACK - oz],
  }
}

function path(ctx, v, pts) {
  ctx.beginPath()
  pts.forEach((pt, i) => {
    const [x, y] = v.p(pt[0], pt[1], pt[2])
    if (i) ctx.lineTo(x, y)
    else ctx.moveTo(x, y)
  })
  ctx.closePath()
}

/**
 * Crta strane konveksnog tela koje gledaju ka kameri. Strana je { pts, fill, stroke?, round? }:
 * `fill` je boja, gradijent, funkcija (screenPts, normal) → boja, ili niz toga (slojevi).
 * `round` (px): uglovi se zaoble potezom iste boje (jakna, sedište).
 */
export function drawFaces(ctx, v, faces, center) {
  for (const face of faces) {
    const [a, b, c] = face.pts
    let n = cross(sub(b, a), sub(c, a))
    if (n[0] === 0 && n[1] === 0 && n[2] === 0) continue
    const m = mean(face.pts)
    if (dot(n, sub(m, center)) < 0) n = [-n[0], -n[1], -n[2]]
    if (dot(n, sub(v.cam, m)) <= 0) continue
    path(ctx, v, face.pts)
    const length = Math.hypot(n[0], n[1], n[2])
    const unit = [n[0] / length, n[1] / length, n[2] / length]
    for (const fill of [].concat(face.fill)) {
      ctx.fillStyle = typeof fill === 'function' ? fill(face.pts.map((p) => v.p(p[0], p[1], p[2])), unit) : fill
      ctx.fill()
      if (face.round) {
        ctx.strokeStyle = ctx.fillStyle
        ctx.lineWidth = face.round
        ctx.lineJoin = 'round'
        ctx.stroke()
      }
    }
    if (face.stroke) {
      ctx.strokeStyle = face.stroke
      ctx.lineWidth = face.lineWidth ?? 1
      ctx.lineJoin = 'round'
      ctx.stroke()
    }
  }
}

/**
 * Kvadar { x0, x1, y0, y1, z0, z1 }; gornja ploha može biti uža ili pomerena
 * (tx0, tx1, tz0, tz1), za kabine sa kosim staklima, torzo vozača i slično.
 * `paint`: { rear, top, side, front?, stroke?, lineWidth?, round? } (round u jedinicama staze).
 * Vraća uglove zadnje strane
 * (z0) na ekranu: { bl, br, tr, tl }, za ukrase na njoj.
 */
export function box(ctx, v, b, paint) {
  const tx0 = b.tx0 ?? b.x0
  const tx1 = b.tx1 ?? b.x1
  const tz0 = b.tz0 ?? b.z0
  const tz1 = b.tz1 ?? b.z1
  const bRL = [b.x0, b.y0, b.z0]
  const bRR = [b.x1, b.y0, b.z0]
  const bFR = [b.x1, b.y0, b.z1]
  const bFL = [b.x0, b.y0, b.z1]
  const tRL = [tx0, b.y1, tz0]
  const tRR = [tx1, b.y1, tz0]
  const tFR = [tx1, b.y1, tz1]
  const tFL = [tx0, b.y1, tz1]
  const { stroke, lineWidth } = paint
  const round = paint.round ? paint.round * v.scale(b.z0) : 0
  const faces = [
    { pts: [bRL, bRR, tRR, tRL], fill: paint.rear, stroke, lineWidth, round },
    { pts: [tRL, tRR, tFR, tFL], fill: paint.top, stroke, lineWidth, round },
    { pts: [bRL, bFL, tFL, tRL], fill: paint.side, stroke, lineWidth, round },
    { pts: [bRR, bFR, tFR, tRR], fill: paint.side, stroke, lineWidth, round },
    { pts: [bFL, bFR, tFR, tFL], fill: paint.front ?? paint.side, stroke, lineWidth, round },
  ]
  drawFaces(ctx, v, faces, mean([bRL, bRR, bFR, bFL, tRL, tRR, tFR, tFL]))
  const [bl, br, tr, tl] = [bRL, bRR, tRR, tRL].map((p) => v.p(p[0], p[1], p[2]))
  return { bl, br, tr, tl }
}

/**
 * Valjak: `axis` 'x' (točak: osovina bočno, centar x/y/z, dužina len) ili 'z' (cisterna,
 * auspuh: od z do z + len). `paint`: { side: (normal) → boja, cap, capRim? }.
 */
export function cylinder(ctx, v, { axis, x, y, z, r, len, sides = 14 }, paint) {
  const ring = (t) => {
    const pts = []
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2
      const c = Math.cos(a) * r
      const s = Math.sin(a) * r
      pts.push(axis === 'x' ? [x - len / 2 + t * len, y + s, z + c] : [x + c, y + s, z + t * len])
    }
    return pts
  }
  const a = ring(0)
  const b = ring(1)
  const faces = []
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides
    faces.push({ pts: [a[i], a[j], b[j], b[i]], fill: (_, n) => paint.side(n) })
  }
  faces.push({ pts: a, fill: paint.cap }, { pts: b, fill: paint.cap })
  drawFaces(ctx, v, faces, axis === 'x' ? [x, y, z] : [x, y, z + len / 2])
}

/** Linija između dve lokalne tačke, debljine `width` jedinica (u px po dubini početka). */
export function line(ctx, v, from, to, width, color) {
  const [x0, y0] = v.p(from[0], from[1], from[2])
  const [x1, y1] = v.p(to[0], to[1], to[2])
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(1, width * v.scale((from[2] + to[2]) / 2))
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.lineTo(x1, y1)
  ctx.stroke()
}

/** Kugla (kaciga, svetla): krug na ekranu sa poluprečnikom po dubini centra. */
export function sphere(ctx, v, [x, y, z], r, fill) {
  const [sx, sy] = v.p(x, y, z)
  const radius = r * v.scale(z)
  ctx.fillStyle = typeof fill === 'function' ? fill(sx, sy, radius) : fill
  ctx.beginPath()
  ctx.arc(sx, sy, radius, 0, Math.PI * 2)
  ctx.fill()
  return { x: sx, y: sy, r: radius }
}

/** Tačka unutar četvorougla (bilinearno, u, w od 0 do 1; w = 0 je donja ivica). */
export function onQuad({ bl, br, tr, tl }, u, w) {
  const bx = bl[0] + (br[0] - bl[0]) * u
  const by = bl[1] + (br[1] - bl[1]) * u
  const tx = tl[0] + (tr[0] - tl[0]) * u
  const ty = tl[1] + (tr[1] - tl[1]) * u
  return [bx + (tx - bx) * w, by + (ty - by) * w]
}

/** Popunjen deo četvorougla [u0, u1] × [w0, w1]. */
export function quadPart(ctx, quad, u0, u1, w0, w1, fill) {
  const pts = [onQuad(quad, u0, w0), onQuad(quad, u1, w0), onQuad(quad, u1, w1), onQuad(quad, u0, w1)]
  ctx.fillStyle = fill
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
  ctx.fill()
}

/** Boja hex6 pomešana sa belom (t > 0) ili crnom (t < 0). */
export function shade(hex6, t, a = 1) {
  const value = parseInt(hex6.slice(1), 16)
  const target = t > 0 ? 255 : 0
  const k = Math.abs(t)
  const mix = (c) => Math.round(c + (target - c) * k)
  return `rgba(${mix((value >> 16) & 255)}, ${mix((value >> 8) & 255)}, ${mix(value & 255)}, ${a})`
}
