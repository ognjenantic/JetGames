import { CODE_COLORS } from './syntax.js'
import { CUBE, drawCube, drawFinalHud, drawMarkers, drawRamp, drawShard } from './finalArt.js'
import { MONO, drawText, fitSize } from './text.js'
import { drawVehicle as drawVehicleArt } from './vehicleArt.js'

/*
 * Crtanje Inheritance Run-a: pseudo-3D staza (perspektiva iz jedne tačke) na 2D canvasu.
 * Samo čita runController.view(), ne menja stanje igre.
 *
 * Kamera je iza vozila i dovoljno iznad njega da se vidi krov (2.5D). Tačka sveta
 * (x bočno, z napred od prednjeg dela vozila, y visina) projektuje se kao:
 * dubina = z + CAM_BACK, ekran = centar + (x, camH - y) * f / dubina.
 * Kamera se diže sa vozilom kad poleti sa rampe (camH), pa tlo "pada" ispod njega.
 * f (žižna daljina u px) se računa iz veličine table, pa se staza uvek uklapa.
 * Vozilo i kocke su mala 3D tela (solid.js), tekst se skalira glatko (text.js).
 */

const CAM_H = 2.05 // visina kamere
const CAM_BACK = 16 // koliko je kamera iza vozila (daleko + uska žiža = blaga perspektiva, kapije se čitaju ranije)
const FAR = 150 // dokle se staza vidi
const NEAR = 0.5 // najmanja dubina koja se još crta
const ROAD_HALF = 1.62
const FRONT = 0.3 // prednji deo vozila (z): kapije i kocke se probijaju kad ih on stigne
const GATE = { half: 0.47, height: 1.72, panel: 0.8, post: 0.06 }
const LABEL = { code: 0.25, hint: 0.12 } // veličina teksta na kapiji (jedinice staze)
const BUILD_TIME = 0.55 // s: novi red kapija se "kompajlira" na stazi (stubovi rastu, kod se ukuca)
const POP_TIME = 0.4 // s: animacija promene klase vozila
const MAX_DPR = 2
const CUBE_FAR = 110 // kocke dalje od ovoga se ne crtaju (zidovi su na 18, dalje su samo tačkice)
const SHARDS = 2 // kocka se raspada na SHARDS³ komada
const PHONE_W = 640 // tabla uža od ovoga (ili niža od PHONE_H) dobija pregled sledećeg reda na nebu
const PHONE_H = 500
const CONFIG_LANES = [-1, 0, 1] // trake s leva na desno (kartice pregleda idu istim redom)

/** Linije C# koda koje lebde na nebu, kao izvorni kod u pozadini editora. */
const SKY_CODE = [
  'public abstract class Vehicle',
  'protected virtual void SpeedUp() { }',
  'public override void Turbo() => base.Turbo();',
  'class SportsCar : Car',
  'var vehicle = VehicleFactory.Create(type);',
  'sealed class RaceCar : SportsCar',
  'public virtual float Armor { get; }',
  'interface IDrivable { void Drive(); }',
]

function rgb(hex6) {
  const value = parseInt(hex6.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}
const alpha = (hex6, a) => {
  const [r, g, b] = rgb(hex6)
  return `rgba(${r}, ${g}, ${b}, ${a})`
}
const clamp01 = (v) => Math.min(1, Math.max(0, v))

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
    accent: product?.colors.accent ?? fromCss('--accent', '#ffb700'),
    from: product?.colors.from ?? fromCss('--accent-from', '#007dfe'),
    via: product?.colors.via ?? fromCss('--accent-via', '#ffb700'),
    to: product?.colors.to ?? fromCss('--accent-to', '#ff0a67'),
  }
}

/**
 * @param reducedMotion prefers-reduced-motion: bez treskanja, bljeskova, iskri i linija brzine
 * @param lite          "Efekti: Lagani" (features/graphics): bez sjaja (shadowBlur), koda na
 *                      nebu, linija brzine i bljeskova, upola manje iskri; menja se sa setLite()
 */
export function createRenderer(canvas, theme, { reducedMotion = false, lite: liteAtStart = false } = {}) {
  const ctx = canvas.getContext('2d')
  let lite = liteAtStart

  // Sjaj (shadowBlur) je najskuplji deo crtanja. U lite modu se svako postavljanje
  // ignoriše na ovom kontekstu, pa važi i za vehicleArt.js i finalArt.js bez provera.
  // configurable: isti canvas može dobiti novi renderer (React StrictMode, nova partija).
  const blur = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'shadowBlur')
  Object.defineProperty(ctx, 'shadowBlur', {
    configurable: true,
    get: () => blur.get.call(ctx),
    set: (value) => {
      blur.set.call(ctx, lite ? 0 : value)
    },
  })

  let width = 0
  let height = 0
  let dpr = 1
  let f = 1 // žižna daljina (px)
  let horizon = 0
  let camX = 0
  let shake = 0
  let flash = 0
  let flashColor = theme.accent
  let camH = CAM_H // visina kamere: raste kad vozilo poleti
  let particles = []
  let rings = []
  let streaks = []
  let shards = [] // komadi razbijenih kocki, u koordinatama sveta (z = pređeni put)
  // Telefon (uska ili niska tabla): kapije su čitljive tek blizu vozila, pa na nebu stoji
  // krupan pregled sledećeg reda (ili zida kocki), poređan po trakama.
  let phone = false
  const shattered = new Set() // kapije kroz koje je vozilo prošlo: ne crtaju se dalje

  /* ---------- projekcija ---------- */

  const depthOf = (z) => z + CAM_BACK
  const sxOf = (x, depth) => width / 2 + ((x - camX) * f) / depth
  const syOf = (y, depth) => horizon + ((camH - y) * f) / depth
  // Projekcija za finalArt.js (f se menja pri promeni veličine, zato getter).
  const P = {
    depthOf,
    sxOf,
    syOf,
    get f() {
      return f
    },
    get camX() {
      return camX
    },
    get camH() {
      return camH
    },
    CAM_BACK,
    NEAR,
    FAR,
    ROAD_HALF,
  }

  /* ---------- pozadina ---------- */

  function drawSky(view) {
    ctx.fillStyle = theme.ink
    ctx.fillRect(0, 0, width, height)

    const sky = ctx.createLinearGradient(0, 0, 0, horizon)
    sky.addColorStop(0, alpha(theme.ink, 0))
    sky.addColorStop(1, alpha(theme.to, 0.14))
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, width, horizon)

    // Sjaj na horizontu u bojama logotipa.
    const r = Math.max(width, height) * 0.6
    const glow = ctx.createRadialGradient(width / 2, horizon, 0, width / 2, horizon, r)
    glow.addColorStop(0, alpha(theme.via, 0.3))
    glow.addColorStop(0.35, alpha(theme.to, 0.1))
    glow.addColorStop(1, alpha(theme.to, 0))
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, width, horizon + r * 0.2)

    // Kod na nebu: sporo klizi u stranu, jedva vidljiv.
    const size = Math.max(10, Math.round(height * 0.022))
    ctx.font = `${size}px ${MONO}`
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    const rows = lite ? 0 : Math.floor(horizon / (size * 2.2))
    for (let i = 0; i < rows; i++) {
      const text = SKY_CODE[i % SKY_CODE.length]
      const drift = reducedMotion ? 0 : (view.elapsed * (6 + (i % 3) * 3)) % (width + 400)
      const x = ((i * 337) % (width + 400)) - 200 - drift
      ctx.globalAlpha = 0.06 + (i / rows) * 0.05
      ctx.fillStyle = theme.muted
      ctx.fillText(text, x < -400 ? x + width + 400 : x, size * 1.6 + i * size * 2.2)
    }
    ctx.globalAlpha = 1

    // Linija horizonta.
    ctx.fillStyle = alpha(theme.via, 0.55)
    ctx.fillRect(0, horizon - 1, width, 2)
  }

  function drawGround(view) {
    const ground = ctx.createLinearGradient(0, horizon, 0, height)
    ground.addColorStop(0, alpha(theme.panel, 1))
    ground.addColorStop(1, theme.ink)
    ctx.fillStyle = ground
    ctx.fillRect(0, horizon, width, height - horizon)

    // Mreža poda: poprečne linije putuju ka vozilu, uzdužne beže ka horizontu.
    ctx.lineWidth = 1
    const step = 4
    const offset = view.distance % step
    for (let z = -CAM_BACK + NEAR + (step - offset); z < FAR; z += step) {
      const depth = depthOf(z)
      const y = syOf(0, depth)
      ctx.strokeStyle = alpha(theme.via, 0.22 * (1 - depth / FAR))
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }
    const nearDepth = NEAR
    for (let x = -14; x <= 14; x += 1.6) {
      ctx.strokeStyle = alpha(theme.via, 0.12)
      ctx.beginPath()
      ctx.moveTo(sxOf(x, nearDepth), syOf(0, nearDepth))
      ctx.lineTo(sxOf(x, FAR), syOf(0, FAR))
      ctx.stroke()
    }
  }

  function drawRoad(view) {
    const near = NEAR
    const far = FAR
    ctx.beginPath()
    ctx.moveTo(sxOf(-ROAD_HALF, near), syOf(0, near))
    ctx.lineTo(sxOf(-ROAD_HALF, far), syOf(0, far))
    ctx.lineTo(sxOf(ROAD_HALF, far), syOf(0, far))
    ctx.lineTo(sxOf(ROAD_HALF, near), syOf(0, near))
    ctx.closePath()
    const asphalt = ctx.createLinearGradient(0, horizon, 0, height)
    asphalt.addColorStop(0, alpha(theme.ink, 0.6))
    asphalt.addColorStop(1, alpha(theme.raised, 0.92))
    ctx.fillStyle = asphalt
    ctx.fill()

    // Neon ivice staze.
    ctx.save()
    ctx.shadowColor = theme.accent
    ctx.shadowBlur = 12
    ctx.strokeStyle = theme.accent
    ctx.lineWidth = 2
    for (const side of [-ROAD_HALF, ROAD_HALF]) {
      ctx.beginPath()
      ctx.moveTo(sxOf(side, near), syOf(0, near))
      ctx.lineTo(sxOf(side, far), syOf(0, far))
      ctx.stroke()
    }
    ctx.restore()

    // Isprekidane linije između traka.
    const dash = 2.2
    const period = 6
    const offset = view.distance % period
    ctx.fillStyle = alpha(theme.fg, 0.45)
    for (const x of [-0.5, 0.5]) {
      for (let z = -CAM_BACK + NEAR - offset; z < FAR; z += period) {
        const z0 = Math.max(z, -CAM_BACK + NEAR)
        const z1 = z + dash
        if (z1 <= z0) continue
        const d0 = depthOf(z0)
        const d1 = depthOf(z1)
        const w0 = (0.035 * f) / d0
        const w1 = (0.035 * f) / d1
        ctx.globalAlpha = clamp01(1 - d1 / FAR)
        ctx.beginPath()
        ctx.moveTo(sxOf(x, d0) - w0, syOf(0, d0))
        ctx.lineTo(sxOf(x, d1) - w1, syOf(0, d1))
        ctx.lineTo(sxOf(x, d1) + w1, syOf(0, d1))
        ctx.lineTo(sxOf(x, d0) + w0, syOf(0, d0))
        ctx.fill()
      }
    }
    ctx.globalAlpha = 1
  }

  /* ---------- kapije ---------- */

  /** Boja kapije po vrsti: nasleđivanje u boji proizvoda, metode kao metode, base kao ključna reč. */
  const gateColor = (gate) => (gate.kind === 'method' ? (gate.mode === 'base' ? CODE_COLORS.keyword : CODE_COLORS.method) : theme.accent)

  /**
   * Kod na kapiji u jednom ili dva reda: dugačak `override X()` se lomi na ključnu reč
   * (manja, gore) i ime metode, da ime ostane krupno.
   */
  function codeLines(code, size, maxWidth) {
    const single = fitSize(ctx, code, size, maxWidth)
    const space = code.indexOf(' ')
    if (single >= size * 0.8 || space <= 0 || code.startsWith(':')) return [{ text: code, size: single }]
    const head = code.slice(0, space)
    const tail = code.slice(space + 1)
    return [
      { text: head, size: fitSize(ctx, head, size * 0.62, maxWidth) },
      { text: tail, size: fitSize(ctx, tail, size, maxWidth) },
    ]
  }

  function drawGate(gate, z, { focus, fade, elapsed, build }) {
    const depth = depthOf(z)
    const s = f / depth
    const cx = sxOf(gate.lane, depth)
    const ground = syOf(0, depth)
    const top = syOf(GATE.height * build, depth)
    const half = GATE.half * s
    const post = Math.max(1.5, GATE.post * s)
    const panelH = GATE.panel * s
    const color = gateColor(gate)
    const pulse = focus && !reducedMotion ? 0.5 + 0.5 * Math.sin(elapsed * 9) : 0

    ctx.save()
    ctx.globalAlpha = fade

    // Polje kapije: providno, sa vertikalnim "scanline" prugama.
    if (build >= 1) {
      const field = ctx.createLinearGradient(0, top, 0, ground)
      field.addColorStop(0, alpha(color, focus ? 0.3 + pulse * 0.1 : 0.14))
      field.addColorStop(1, alpha(color, 0.02))
      ctx.fillStyle = field
      ctx.fillRect(cx - half, top, half * 2, ground - top)
      if (s > 30) {
        ctx.fillStyle = alpha(color, 0.08)
        for (let i = 1; i < 6; i++) ctx.fillRect(cx - half + (i * half * 2) / 6, top + panelH, 1, ground - top - panelH)
      }
    }

    // Stubovi (rastu iz tla dok se red gradi).
    ctx.shadowColor = color
    ctx.shadowBlur = focus ? 18 + pulse * 10 : 6
    ctx.fillStyle = focus ? color : alpha(color, 0.7)
    ctx.fillRect(cx - half - post / 2, top, post, ground - top)
    ctx.fillRect(cx + half - post / 2, top, post, ground - top)

    // Tabla sa kodom na vrhu kapije: kod se "ukuca" posle stubova.
    const typed = clamp01((build - 0.45) / 0.55)
    if (typed > 0) {
      ctx.shadowBlur = focus ? 14 : 0
      ctx.fillStyle = alpha(theme.panel, 0.95)
      ctx.strokeStyle = focus ? color : alpha(color, 0.6)
      ctx.lineWidth = Math.max(1, s * 0.014)
      const radius = Math.min(10, panelH * 0.18)
      ctx.beginPath()
      ctx.roundRect(cx - half - post / 2, top, half * 2 + post, panelH, radius)
      ctx.fill()
      ctx.stroke()
      ctx.shadowBlur = 0

      // Tekst se pojavi postepeno dok je još sitan, umesto da "iskoči".
      const maxWidth = (half * 2 + post) * 0.9
      const code = typed >= 1 ? gate.code : gate.code.slice(0, Math.ceil(gate.code.length * typed))
      const lines = codeLines(code, LABEL.code * s, maxWidth)
      const visible = clamp01((lines[lines.length - 1].size - 3) / 5)
      if (visible > 0) {
        ctx.globalAlpha = fade * visible
        // Pregled efekta ("Speed +4 · Armor −1") ide u dva reda, da bude krupniji.
        const hints = typed >= 1 && gate.hint ? gate.hint.split(' · ') : []
        const hintSize = hints.length ? Math.min(...hints.map((h) => fitSize(ctx, h, LABEL.hint * s, maxWidth, 500))) : 0
        const hintH = hints.length * hintSize * 1.2
        const total = lines.reduce((sum, line) => sum + line.size * 1.08, 0)
        const gap = hints.length ? panelH * 0.05 : 0
        let y = top + (panelH - hintH - total - gap) / 2
        for (const line of lines) {
          drawText(ctx, line.text, cx, y + line.size * 0.54, line.size, { code: true })
          y += line.size * 1.08
        }
        y += gap
        for (const hint of hints) {
          drawText(ctx, hint, cx, y + hintSize * 0.6, hintSize, { weight: 500, color: theme.muted })
          y += hintSize * 1.2
        }
      }
    }
    ctx.restore()
  }

  /** Ciljna linija (kraj staze sa preprekama) na udaljenosti z od vozila. */
  function drawFinish(z) {
    if (z > FAR || z < -CAM_BACK + NEAR) return
    const depth = depthOf(z)
    const s = f / depth
    const y = syOf(0, depth)
    const x0 = sxOf(-ROAD_HALF, depth)
    const x1 = sxOf(ROAD_HALF, depth)
    const cell = Math.max(2, 0.18 * s)
    ctx.save()
    ctx.globalAlpha = clamp01((FAR - z) / 30)
    // Šahovska traka cilja.
    for (let row = 0; row < 2; row++) {
      for (let i = 0, x = x0; x < x1; i++, x += cell) {
        ctx.fillStyle = (i + row) % 2 === 0 ? alpha(theme.fg, 0.85) : alpha(theme.ink, 0.85)
        ctx.fillRect(x, y - cell * (row + 1) * 0.35, Math.min(cell, x1 - x), cell * 0.35)
      }
    }
    ctx.shadowColor = theme.accent
    ctx.shadowBlur = 16
    drawText(ctx, 'FINISH', (x0 + x1) / 2, y - cell * 1.2, 0.36 * s, { weight: 700, baseline: 'bottom', color: theme.accent })
    ctx.restore()
  }

  /** Redovi kapija, cilj, kocke, krhotine i vozilo, od najdaljeg ka najbližem (bliže prekriva dalje). */
  function drawTrack(view) {
    const items = []
    for (const row of view.rows) {
      const z = row.z - view.distance
      if (z > FAR || z < -1.2) continue
      items.push({ z, draw: () => drawRow(view, row, z) })
    }
    const final = view.final
    if (final?.kind === 'launch') {
      items.push({ z: final.ramp.start - view.distance, draw: () => drawRamp(ctx, P, view, theme) })
      items.push({ z: final.takeoffZ - view.distance + 1, draw: () => drawMarkers(ctx, P, view, theme) })
    }
    if (final?.kind === 'obstacles') {
      items.push({ z: final.end - view.distance, draw: () => drawFinish(final.end - view.distance) })
      // Kocka koju će vozilo probiti: prvi sledeći zid, traka u koju vozilo ide.
      const next = final.obstacles.find((o) => !o.resolved && o.z - view.distance > -FRONT)
      for (const obstacle of final.obstacles) {
        // Kocka počinje na obstacle.z, a vozilo je probija prednjim delom (FRONT).
        const z = obstacle.z - view.distance + FRONT
        if (obstacle.resolved === 'smashed' || z > CUBE_FAR || z < -4) continue
        const target = next && obstacle.z === next.z && obstacle.lane === view.lane ? 1 : 0
        // Daleko se pojavljuje postepeno, a kocke pored vozila nestaju čim prođu kameru.
        const fade = clamp01((CUBE_FAR - z) / 25) * clamp01((z + 4) / 2.5)
        items.push({ z, draw: () => drawCube(ctx, P, obstacle, z, theme, { target, fade }) })
      }
    }
    for (const shard of shards) {
      const z = shard.z - view.distance
      if (z < -2 || z > FAR) continue // iza vozila nestaju, da ne preseku kameru
      items.push({ z, draw: () => drawShard(ctx, P, shard, z, theme) })
    }
    const rear = FRONT - view.look.length
    items.push({ z: rear, draw: () => drawVehicle(view, rear) })
    items.sort((a, b) => b.z - a.z)
    for (const item of items) item.draw()
  }

  function drawRow(view, row, z) {
    const upcoming = row === view.next
    // Daleko se pojavljuje postepeno, a iza vozila brzo nestaje (inače bi preko kamere bila ogromna).
    const fade = clamp01((FAR - z) / 30) * clamp01(1 + z / 1.2)
    const build = reducedMotion ? 1 : clamp01((view.elapsed - row.bornAt) / BUILD_TIME)
    for (const gate of row.gates) {
      if (shattered.has(gate.id)) continue
      const focus = upcoming && z < 45 && gate.lane === view.lane
      drawGate(gate, z, { focus, fade, elapsed: view.elapsed, build })
    }
  }

  /* ---------- vozilo ---------- */

  function drawVehicle(view, rear) {
    const since = view.elapsed - view.changedAt
    drawVehicleArt(ctx, P, {
      look: view.look,
      name: view.plate,
      x: view.x,
      y: view.y,
      z: rear,
      tilt: reducedMotion ? 0 : Math.max(-0.12, Math.min(0.12, view.vx * 0.03)),
      bob: reducedMotion || view.y > 0 ? 0 : Math.sin(view.elapsed * 24) * 0.006,
      theme,
      pop: reducedMotion ? 0 : clamp01(1 - since / POP_TIME) ** 2,
    })
  }

  /** Krhotine: kosi hitac sa gravitacijom, odskok od tla i trenje. */
  function updateShards(dt) {
    shards = shards.filter((shard) => {
      shard.life -= dt
      if (shard.life <= 0) return false
      shard.vy -= 16 * dt
      shard.x += shard.vx * dt
      shard.y += shard.vy * dt
      shard.z += shard.vz * dt
      if (shard.y < shard.size / 2) {
        shard.y = shard.size / 2
        shard.vy = Math.abs(shard.vy) * 0.3
        shard.vx *= 0.6
        shard.vz *= 0.6
      }
      return true
    })
  }

  /* ---------- efekti ---------- */

  function updateStreaks(view, dt) {
    if (reducedMotion || lite || dt === 0) return
    // Linije brzine: izleću iz tačke nestajanja ka ivicama ekrana.
    if (streaks.length < 26 && Math.random() < dt * 30) {
      // Samo donja polovina (pod pored staze), na nebu bi izgledale kao ogrebotine.
      const angle = 0.12 + Math.random() * (Math.PI - 0.24)
      streaks.push({ angle, r: 30 + Math.random() * 60, speed: 0.6 + Math.random() * 0.8 })
    }
    const ox = width / 2
    const oy = horizon
    ctx.lineWidth = 1.5
    streaks = streaks.filter((streak) => {
      streak.r *= 1 + dt * 2.6 * streak.speed * (view.speed / 14)
      const len = streak.r * 0.18
      const cos = Math.cos(streak.angle)
      const sin = Math.sin(streak.angle)
      // Crtaju se pre staze, pa ih ona prekrije: ne smetaju čitanju kapija.
      const a = clamp01(streak.r / (width * 0.6)) * 0.3
      ctx.strokeStyle = alpha(theme.fg, a)
      ctx.beginPath()
      ctx.moveTo(ox + cos * streak.r, oy + sin * streak.r * 0.6)
      ctx.lineTo(ox + cos * (streak.r + len), oy + sin * (streak.r + len) * 0.6)
      ctx.stroke()
      return streak.r < Math.max(width, height)
    })
  }

  function drawEffects(dt) {
    rings = rings.filter((ring) => {
      ring.age += dt
      const t = ring.age / ring.life
      if (t >= 1) return false
      if (t < 0) return true // talas sa zadrškom još nije krenuo
      ctx.save()
      ctx.globalAlpha = 1 - t
      ctx.strokeStyle = ring.color
      ctx.shadowColor = ring.color
      ctx.shadowBlur = 16
      ctx.lineWidth = 3 * (1 - t) + 1
      const grow = 1 + t * ring.spread
      ctx.beginPath()
      ctx.roundRect(ring.x - (ring.w * grow) / 2, ring.y - (ring.h * grow) / 2, ring.w * grow, ring.h * grow, 10)
      ctx.stroke()
      ctx.restore()
      return true
    })

    particles = particles.filter((p) => {
      p.age += dt
      if (p.age >= p.life) return false
      p.vy += 900 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      ctx.globalAlpha = 1 - p.age / p.life
      ctx.fillStyle = p.color
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
      return true
    })
    ctx.globalAlpha = 1

    if (flash > 0 && !lite) {
      ctx.fillStyle = alpha(flashColor, flash * 0.18)
      ctx.fillRect(0, 0, width, height)
      flash = Math.max(0, flash - dt * 3)
    }
  }

  function burst(x, y, colors, count) {
    if (reducedMotion) return
    for (let i = 0; i < (lite ? count / 2 : count); i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = 160 + Math.random() * 320
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 220,
        size: 2 + Math.random() * 4,
        color: colors[i % colors.length],
        age: 0,
        life: 0.5 + Math.random() * 0.5,
      })
    }
  }

  /* ---------- pregled sledećeg reda (telefon) ---------- */

  /** Kartice sledećeg reda kapija ili sledećeg zida kocki, po trakama; null kad nema šta da se pokaže. */
  function previewOf(view) {
    const final = view.final
    if (final?.kind === 'obstacles') {
      if (final.mode !== 'drive') return null
      const next = final.obstacles.find((o) => !o.resolved && o.z - view.distance > -FRONT)
      if (!next) return null
      const cards = final.obstacles
        .filter((o) => o.z === next.z)
        .map((o) => ({ lane: o.lane, name: o.type.id.replace(/Exception$/, ''), hints: [`−${o.type.damage} HP`], color: theme.danger }))
      return { title: 'catch', z: next.z - view.distance, cards, appear: 1 }
    }
    if (final || !view.next) return null
    const row = view.next
    const z = row.z - view.distance
    if (z > FAR) return null
    const appear = reducedMotion ? 1 : clamp01((view.elapsed - row.bornAt) / BUILD_TIME)
    const cards = row.gates.map((gate) => ({
      lane: gate.lane,
      code: gate.code,
      hints: gate.hint ? gate.hint.split(' · ') : [],
      color: gateColor(gate),
    }))
    return { title: row.kind === 'fork' ? 'final' : 'next', z, cards, appear }
  }

  /**
   * Tri kartice na nebu (levo, sredina, desno = trake): kod kapije i pregled efekta, ili
   * izuzetak i šteta kocke. Kartica trake u kojoj je vozilo je istaknuta. Bez sjaja
   * (shadowBlur), da ne košta na telefonu.
   */
  function drawPreview(view) {
    const preview = previewOf(view)
    if (!preview) return
    const portrait = width < height
    // HUD završne faze (gore levo): uspravno kartice idu ispod njega, položeno desno od njega.
    const hud = view.final ? Math.max(0.75, Math.min(1.2, width / 900)) : 0
    const left = !portrait && hud ? 236 * hud + 8 : 10
    const gap = 8
    const cardW = Math.min(170, (width - left - 10 - gap * 2) / 3)
    // Iznad kartica je red sa naslovom. Nisko nebo (telefon položeno): kartica je kod u jednom
    // redu i efekat u jednom redu, da ne pokrije stazu.
    const top = (portrait && hud ? 16 * hud + 14 * hud * 1.4 + 18 * hud * 3 + 12 : 8) + 16
    const flat = horizon - top < 120
    const hintSize = flat ? 11 : Math.min(13, Math.max(10, cardW * 0.095))
    const codeSize = flat ? 15 : Math.min(22, cardW * 0.15)
    const codeH = codeSize * (flat ? 1.25 : 2.25)
    const hintRows = flat ? 1 : 2
    const cardH = codeH + hintSize * 1.25 * hintRows + 14
    const total = cardW * 3 + gap * 2
    const x0 = Math.max(left, (width - total) / 2)
    const y = Math.max(top, Math.min(horizon - cardH - 10, horizon * 0.42 - cardH / 2))
    const near = clamp01(preview.z / 3) // tik pred kapijom kartice blede (kapija je tada krupna)
    const alphaAll = preview.appear * (0.35 + 0.65 * near)
    if (alphaAll <= 0) return

    ctx.save()
    ctx.globalAlpha = alphaAll
    // Naslov: šta je sledeće i koliko je daleko.
    const label = { next: '// sledeći red', final: '// završna faza', catch: '// sledeći zid' }[preview.title]
    drawText(ctx, label, x0, y - 7, 11, { weight: 500, align: 'left', baseline: 'bottom', color: theme.muted })
    drawText(ctx, `${Math.max(0, Math.round(preview.z))} m`, x0 + total, y - 7, 11, {
      weight: 600,
      align: 'right',
      baseline: 'bottom',
      color: theme.accent,
    })

    for (const card of preview.cards) {
      const i = CONFIG_LANES.indexOf(card.lane)
      const x = x0 + i * (cardW + gap)
      const active = card.lane === view.lane
      ctx.beginPath()
      ctx.roundRect(x, y, cardW, cardH, 8)
      ctx.fillStyle = alpha(active ? theme.raised : theme.panel, 0.92)
      ctx.fill()
      ctx.lineWidth = active ? 2 : 1
      ctx.strokeStyle = active ? card.color : alpha(card.color, 0.4)
      ctx.stroke()

      const maxWidth = cardW - 12
      const cx = x + cardW / 2
      // Gornji deo kartice: kod (jedan ili dva reda) ili ime izuzetka, centrirano u visini.
      if (card.code && flat) {
        drawText(ctx, card.code, cx, y + 8 + codeH / 2, codeSize, { code: true, maxWidth })
      } else if (card.code) {
        const lines = codeLines(card.code, codeSize, maxWidth)
        const linesH = lines.reduce((sum, line) => sum + line.size * 1.1, 0)
        let cy = y + 8 + (codeH - linesH) / 2
        for (const line of lines) {
          drawText(ctx, line.text, cx, cy + line.size * 0.55, line.size, { code: true })
          cy += line.size * 1.1
        }
      } else {
        const size = fitSize(ctx, card.name, codeSize * 0.8, maxWidth, 700)
        drawText(ctx, card.name, cx, y + 8 + codeH / 2, size, { weight: 700, color: '#ffd7dc' })
      }
      let ty = y + 8 + codeH + 2
      for (const hint of flat ? [card.hints.join(' · ')] : card.hints) {
        drawText(ctx, hint, cx, ty + hintSize * 0.6, hintSize, {
          weight: card.code ? 500 : 700,
          color: card.code ? (active ? theme.fg : theme.muted) : card.color,
          maxWidth,
        })
        ty += hintSize * 1.25
      }
    }
    ctx.restore()
  }

  /** Sredina vozila na ekranu (za efekte) i broj piksela po jedinici na njegovoj dubini. */
  function carPoint(view) {
    const depth = depthOf(FRONT - view.look.length / 2)
    return { x: sxOf(view.x, depth), y: syOf(view.y + 0.35, depth), s: f / depth }
  }

  /* ---------- javni API ---------- */

  return {
    setLite(value) {
      lite = value
      if (lite) streaks = []
    },

    resize(w, h) {
      width = w
      height = h
      // Telefoni imaju gustinu 3: dupla gustina je dovoljno oštra, a crta se 2,25x manje piksela.
      dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      // Staza (3 trake + ivice) mora stati u širinu, a zadnji deo vozila stoji na ~88% visine.
      f = CAM_BACK * Math.min(h * 0.3, w * 0.26)
      phone = w < PHONE_W || h < PHONE_H
      horizon = h * 0.88 - (CAM_H * f) / depthOf(-1.1)
    },

    /** Tačka sveta (x bočno, z napred od vozila, y visina) u koordinatama prozora. */
    clientPoint(x, z, y = 0) {
      const rect = canvas.getBoundingClientRect()
      const depth = Math.max(NEAR, depthOf(z))
      return { x: rect.left + sxOf(x, depth), y: rect.top + syOf(y, depth) }
    },

    /** Prolazak kroz kapiju: kapija prsne u obris koji se širi i iskre u bojama logotipa. */
    gate(event) {
      shattered.add(event.gate.id)
      const depth = CAM_BACK
      const s = f / depth
      const x = sxOf(event.gate.lane, depth)
      const y = syOf(GATE.height / 2, depth)
      const color = gateColor(event.gate)
      const colors = event.gate.kind === 'inheritance' ? [theme.from, theme.via, theme.to, '#ffffff'] : [color, '#ffffff']
      rings.push({ x, y, w: GATE.half * 2 * s, h: GATE.height * s, age: 0, life: 0.55, spread: 0.5, color })
      burst(x, syOf(GATE.height - GATE.panel / 2, depth), colors, 26)
      flash = reducedMotion ? 0 : 1
      if (!reducedMotion) shake = Math.max(shake, 5)
    },

    /** Vozilo je postalo nova klasa: talas oko vozila i iskre. */
    evolve(view) {
      const { x, y, s } = carPoint(view)
      const color = theme.accent
      rings.push({ x, y, w: 0.8 * s, h: 0.5 * s, age: 0, life: 0.6, spread: 1.4, color })
      rings.push({ x, y, w: 0.8 * s, h: 0.5 * s, age: -0.12, life: 0.7, spread: 2.2, color: '#ffffff' })
      burst(x, y, [theme.from, theme.via, theme.to], 34)
    },

    /** Poziv metode: kratak talas oko vozila u boji metode (ili ključne reči za base). */
    call(view, gate) {
      const { x, y, s } = carPoint(view)
      const color = gate.mode === 'base' ? CODE_COLORS.keyword : CODE_COLORS.method
      rings.push({ x, y, w: 0.7 * s, h: 0.4 * s, age: 0, life: 0.45, spread: 1.2, color })
    },

    /** Odlazak sa rampe: bljesak, talas i iskre iza vozila. */
    takeoff(view) {
      const { x, y, s } = carPoint(view)
      rings.push({ x, y, w: 0.9 * s, h: 0.5 * s, age: 0, life: 0.7, spread: 2.5, color: theme.accent })
      burst(x, y, [theme.from, theme.via, theme.to, '#ffffff'], 40)
      flashColor = theme.accent
      flash = reducedMotion ? 0 : 1
      if (!reducedMotion) shake = Math.max(shake, 8)
    },

    /** Boost u vazduhu: plamen ispod i iza vozila. */
    boost(view) {
      const { x, y, s } = carPoint(view)
      if (reducedMotion) return
      for (let i = 0; i < 22; i++) {
        particles.push({
          x: x + (Math.random() - 0.5) * 0.3 * s,
          y: y + 0.1 * s,
          vx: (Math.random() - 0.5) * 140,
          vy: 120 + Math.random() * 260,
          size: 3 + Math.random() * 5,
          color: [theme.from, theme.via, '#ffffff'][i % 3],
          age: 0,
          life: 0.35 + Math.random() * 0.3,
        })
      }
    },

    /** Sletanje: prašina sa strana i udarac. */
    land(view) {
      const { x, s } = carPoint(view)
      const y = syOf(0, depthOf(FRONT - view.look.length / 2))
      rings.push({ x, y, w: 1.1 * s, h: 0.2 * s, age: 0, life: 0.5, spread: 1.6, color: theme.fg })
      burst(x, y, [theme.muted, theme.fg, theme.via], 30)
      if (!reducedMotion) shake = Math.max(shake, 12)
    },

    /**
     * Vozilo je probilo kocku: kocka se raspadne na manje kocke koje odlete napred i
     * u stranu, pa padnu na stazu i ostanu iza vozila. Ekran kratko bljesne crveno.
     */
    smash(view, obstacle) {
      const n = SHARDS
      const piece = CUBE / n
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          for (let k = 0; k < n; k++) {
            const ox = (i + 0.5) / n - 0.5
            const oy = (j + 0.5) / n
            shards.push({
              x: obstacle.lane + ox * CUBE,
              y: oy * CUBE,
              z: obstacle.z + FRONT + ((k + 0.5) / n) * CUBE,
              vx: ox * 3.5 + (Math.random() - 0.5) * 1.6,
              vy: 1.2 + oy * 2.2 + Math.random() * 1.6,
              vz: view.speed * (1.05 + Math.random() * 0.35),
              size: piece * (0.45 + Math.random() * 0.3),
              tone: -0.6 + Math.random() * 0.5,
              life: 1 + Math.random() * 0.4,
            })
          }
        }
      }
      const { x, y, s } = carPoint(view)
      rings.push({ x, y: y - 0.2 * s, w: 0.9 * s, h: 0.7 * s, age: 0, life: 0.4, spread: 1.3, color: theme.danger })
      burst(x, y - 0.3 * s, [theme.danger, '#ffd7dc', '#ffffff'], 12)
      flashColor = theme.danger
      flash = reducedMotion ? 0 : 0.7
    },

    /** Vozilo je uništeno: velika eksplozija. */
    wreck(view) {
      const { x, y, s } = carPoint(view)
      rings.push({ x, y, w: 1 * s, h: 0.7 * s, age: 0, life: 0.8, spread: 3, color: theme.danger })
      rings.push({ x, y, w: 1 * s, h: 0.7 * s, age: -0.15, life: 0.9, spread: 4, color: '#ffffff' })
      burst(x, y, [theme.danger, '#ffb3bd', theme.via, '#ffffff'], 70)
      flashColor = theme.danger
      flash = reducedMotion ? 0 : 1
      if (!reducedMotion) shake = Math.max(shake, 18)
    },

    /** Kraj staze sa preprekama: iskre u bojama logotipa. */
    clear(view) {
      const { x, y, s } = carPoint(view)
      rings.push({ x, y, w: 1 * s, h: 0.6 * s, age: 0, life: 0.7, spread: 3, color: theme.accent })
      burst(x, y, [theme.from, theme.via, theme.to, '#ffffff'], 50)
      flashColor = theme.accent
      flash = reducedMotion ? 0 : 1
    },

    draw(view, dt) {
      if (width <= 0 || height <= 0) return
      // Kamera prati vozilo uvis: vozilo se na ekranu podigne najviše malo, dalje "pada" tlo.
      camH = CAM_H + Math.max(0, view.y - 0.9)
      camX = reducedMotion ? view.x * 0.55 : camX + (view.x * 0.55 - camX) * Math.min(1, dt * 6)

      let sx = 0
      let sy = 0
      if (shake > 0) {
        sx = (Math.random() - 0.5) * shake
        sy = (Math.random() - 0.5) * shake
        shake = Math.max(0, shake - dt * 30)
      }
      ctx.setTransform(dpr, 0, 0, dpr, dpr * sx, dpr * sy)
      drawSky(view)
      drawGround(view)
      updateStreaks(view, dt)
      drawRoad(view)
      updateShards(dt)
      drawTrack(view)
      drawEffects(dt)
      if (phone) drawPreview(view)
      drawFinalHud(ctx, view, theme, width)
    },
  }
}
