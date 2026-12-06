import { allocCall, hex } from './terms.js'

/*
 * Logika Malloc Tower-a (CLion): toranj od memorijskih blokova na heap-u.
 * Engine ne zna za canvas ni za React: update(dt) i drop() vraćaju događaje,
 * a index.jsx ih prevodi u skor, zvuk i efekte, render.js crta view().
 *
 * Svet je fiksan (WORLD_W x WORLD_H) i skalira se; 1 px širine bloka = 1 bajt.
 * Blok klizi levo-desno iznad vrha tornja i spušta se na Space/klik. Deo koji
 * visi preko prethodnog bloka se odseca (greška alokacije), a blok koji uopšte
 * ne pogodi toranj je Segmentation fault i kraj partije.
 */

export const WORLD_W = 1040
export const WORLD_H = 600
export const CENTER = 520
export const BLOCK_H = 34
export const BASE_Y = 470 // vrh .bss segmenta: odavde heap raste naviše (brk)
export const START_W = 256 // bajtova
export const RANGE = 250 // koliko daleko od sredine ide centar bloka
export const PAGE_BLOCKS = 8 // blokova po stranici (4 KiB)
export const VPN_BASE = 0x5591a // prva virtuelna stranica heap-a

const SPEED = { start: 230, perBlock: 11, max: 640 } // px/s
const PERFECT_POINTS = 40
const PAGE_BONUS = 100
const GROW = 16 // realloc: perfect niz vraća bajtove
const GROW_EVERY = 3
const PAGE_FAULT_STALL = 0.6 // s: nova stranica se mapira pre nego što blok stigne
const SWAP_CHANCE = 0.22
const MIN_OVERLAP = 2

export const COMBO_STEP = 3
export const comboMultiplier = (combo) => Math.min(3, 1 + 0.5 * Math.floor(combo / COMBO_STEP))

/** Prozor za PERFECT raste sa brzinom, da bi bio dostižan i pri vrhu. */
export const perfectTolerance = (speed) => 5 + speed * 0.018

/** Ozbiljnost greške po odsečenom delu: mali je padding, veliki fragmentacija. */
function cutKind(ratio, side) {
  if (ratio <= 0.12) return 'misaligned'
  if (ratio >= 0.45) return 'fragmentation'
  return side === 'right' ? 'overflow' : 'underflow'
}

const align16 = (n) => Math.ceil(n / 16) * 16
const randomPfn = () => 0x1a0 + Math.floor(Math.random() * 0x260)

/**
 * layout (render.js `layoutFor`): uska tabla (telefon uspravno) ima kraći hod bloka (`range`),
 * sporije klizanje (`speedScale`) i više blokove (`blockH`), da bi kadar bio uži, a sve krupnije.
 */
export function createEngine({ range = RANGE, speedScale = 1, blockH = BLOCK_H } = {}) {
  const base = { x: CENTER - START_W / 2, w: START_W }
  const tower = []
  const pages = [{ vpn: VPN_BASE, pfn: randomPfn() }]
  let current = null
  let stall = 0
  let elapsed = 0
  let dir = 1
  let combo = 0
  let dead = null
  let pageOffset = 0
  let nextSeed = Math.floor(Math.random() * 8)
  let lastSwap = false
  let lastEvent = null // poslednja alokacija ili greška, za statusnu traku

  const stats = {
    perfect: 0,
    cuts: 0,
    bytes: 0,
    leaked: 0,
    errors: {},
    pageFaults: 0,
    swaps: 0,
    reallocs: 0,
    maxCombo: 0,
    maxWidth: START_W,
  }
  const learned = []
  const learn = (...ids) => {
    for (const id of ids) if (!learned.includes(id)) learned.push(id)
  }
  learn('segments')

  const top = () => tower.at(-1) ?? base
  const level = () => tower.length
  const speedFor = (n) => Math.min(SPEED.max, SPEED.start + SPEED.perBlock * n) * speedScale
  const pageIndex = () => Math.floor(level() / PAGE_BLOCKS)
  const rowY = (n) => BASE_Y - (n + 1) * blockH

  function spawn(events) {
    const w = top().w
    const n = level()
    const page = pageIndex()
    const swap = page >= 2 && !lastSwap && Math.random() < SWAP_CHANCE
    lastSwap = swap
    const center = CENTER - dir * range
    current = {
      c: center,
      w,
      y: rowY(n),
      dir,
      speed: speedFor(n),
      swap,
      age: 0,
      call: allocCall(Math.round(w), nextSeed++),
      addr: ((VPN_BASE + page) << 12) + pageOffset,
    }
    dir = -dir
    if (swap) events.push({ type: 'swap', y: current.y })
  }

  spawn([])

  function place(block, events) {
    const bytes = Math.round(block.w)
    tower.push(block)
    stats.bytes += bytes
    pageOffset += align16(bytes)
    learn('malloc')
    if (level() % PAGE_BLOCKS === 0) {
      // Stranica je puna: upisuje se u tabelu stranica, a sledeći blok je na novoj stranici (page fault).
      const page = pageIndex()
      pages.push({ vpn: VPN_BASE + page, pfn: randomPfn() })
      pageOffset = 0
      stats.pageFaults++
      learn('page', 'pageFault', 'tlb')
      events.push({ type: 'page', page, points: PAGE_BONUS, y: block.y, vpn: VPN_BASE + page })
      current = null
      stall = PAGE_FAULT_STALL
    } else {
      spawn(events)
    }
  }

  return {
    update(dt) {
      const events = []
      if (dead) return events
      elapsed += dt
      if (stall > 0) {
        stall -= dt
        if (stall <= 0) {
          stall = 0
          spawn(events)
        }
        return events
      }
      if (!current) return events
      current.age += dt
      current.c += current.dir * current.speed * dt
      if (current.c > CENTER + range) {
        current.c = CENTER + range - (current.c - CENTER - range)
        current.dir = -1
      } else if (current.c < CENTER - range) {
        current.c = CENTER - range + (CENTER - range - current.c)
        current.dir = 1
      }
      return events
    },

    /** Spuštanje bloka. Vraća događaje: perfect, cut ili segfault (+ page, realloc). */
    drop() {
      const events = []
      if (dead || !current || current.age < 0.12) return events
      const block = current
      const below = top()
      const x = block.c - block.w / 2
      const left = Math.max(x, below.x)
      const right = Math.min(x + block.w, below.x + below.w)
      const overlap = right - left
      const delta = x - below.x
      const comboBefore = combo

      if (overlap < MIN_OVERLAP) {
        // Blok je pao pored tornja: adresa van mapiranog dela heap-a.
        dead = { x, y: block.y, w: block.w, addr: block.addr }
        current = null
        stats.errors.segfault = 1
        learn('segfault')
        combo = 0
        lastEvent = { ok: false, text: 'SIGSEGV', detail: `Segmentation fault at ${hex(block.addr)}` }
        events.push({ type: 'segfault', x, y: block.y, w: block.w, addr: block.addr, side: delta > 0 ? 'right' : 'left' })
        return events
      }

      if (Math.abs(delta) <= perfectTolerance(block.speed)) {
        combo++
        stats.perfect++
        stats.maxCombo = Math.max(stats.maxCombo, combo)
        learn('alignment')
        const multiplier = comboMultiplier(comboBefore)
        const points = Math.round(PERFECT_POINTS * multiplier * (block.swap ? 2 : 1))
        let w = below.w
        let px = below.x
        let grown = 0
        if (combo % GROW_EVERY === 0 && w < START_W) {
          grown = Math.min(GROW, START_W - w)
          w += grown
          px -= grown / 2
          stats.reallocs++
          learn('realloc')
        }
        const placed = { x: px, w, y: block.y, call: block.call, addr: block.addr, perfect: true, swap: block.swap, n: level() }
        if (block.swap) {
          stats.swaps++
          learn('swap')
        }
        lastEvent = { ok: true, text: block.call, detail: '' }
        events.push({ type: 'perfect', points, combo, x: CENTER, y: block.y, cx: px + w / 2, w, swap: block.swap, grown })
        if (grown) {
          lastEvent = { ok: true, text: `realloc(p, ${Math.round(w)})`, detail: `+${grown} B` }
          events.push({ type: 'realloc', grown, y: block.y, cx: px + w / 2, w })
        }
        stats.maxWidth = Math.max(stats.maxWidth, w)
        place(placed, events)
        return events
      }

      // Delimičan pogodak: ostaje samo preklapanje, višak pada (bajtovi su izgubljeni).
      combo = 0
      const cut = block.w - overlap
      const side = delta > 0 ? 'right' : 'left'
      const kind = cutKind(cut / block.w, side)
      stats.cuts++
      stats.leaked += Math.round(cut)
      stats.errors[kind] = (stats.errors[kind] ?? 0) + 1
      learn(kind)
      if (kind === 'fragmentation') learn('leak')
      if (block.swap) {
        stats.swaps++
        learn('swap')
      }
      const points = Math.round((10 + 15 * (overlap / block.w)) * (block.swap ? 2 : 1))
      const piece = side === 'right' ? { x: right, w: cut } : { x, w: cut }
      lastEvent = { ok: false, text: kind, detail: `${Math.round(cut)} B` }
      events.push({
        type: 'cut',
        kind,
        side,
        points,
        bytes: Math.round(cut),
        region: Math.round(overlap),
        piece: { ...piece, y: block.y },
        y: block.y,
        cx: left + overlap / 2,
        swap: block.swap,
      })
      place({ x: left, w: overlap, y: block.y, call: block.call, addr: block.addr, swap: block.swap, n: level() }, events)
      return events
    },

    combo: () => combo,

    view() {
      return {
        elapsed,
        base,
        tower,
        current: current && { ...current, x: current.c - current.w / 2, top: top() },
        stall,
        level: level(),
        pages,
        page: pageIndex(),
        nextVpn: VPN_BASE + pageIndex(),
        dead,
        combo,
        tolerance: current ? perfectTolerance(current.speed) : 0,
      }
    },

    hud() {
      const width = Math.round(current?.w ?? top().w)
      return {
        width,
        used: stats.bytes,
        leaked: stats.leaked,
        page: pageIndex(),
        pageFill: level() % PAGE_BLOCKS, // blokova na trenutnoj stranici; pun red = page fault
        frag: stats.bytes + stats.leaked > 0 ? Math.round((stats.leaked / (stats.bytes + stats.leaked)) * 100) : 0,
        last: lastEvent,
        swap: Boolean(current?.swap),
      }
    },

    summary() {
      const total = stats.bytes + stats.leaked
      const drops = stats.perfect + stats.cuts + (dead ? 1 : 0)
      return {
        blocks: level(),
        perfect: stats.perfect,
        cuts: stats.cuts,
        bytes: stats.bytes,
        leaked: stats.leaked,
        fragmentation: total > 0 ? Math.round((stats.leaked / total) * 100) : 0,
        accuracy: drops > 0 ? Math.round((stats.perfect / drops) * 100) : 0,
        errors: { ...stats.errors },
        pages: pages.length - 1,
        pageFaults: stats.pageFaults,
        swaps: stats.swaps,
        reallocs: stats.reallocs,
        maxCombo: stats.maxCombo,
        width: Math.round(top().w),
        death: dead ? 'segfault' : null,
        learned: [...learned],
      }
    },
  }
}
