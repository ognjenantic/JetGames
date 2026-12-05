import { useEffect, useRef } from 'react'
import { sfx } from '../../audio/sfx.js'

/*
 * Garbage Collector (IntelliJ IDEA): padaju imena promenljivih. Sive ("unused", kao u IDE inspekciji)
 * se hvataju kolektorom, a ona koja se još koriste treba izbeći.
 *
 * Igra crta na canvas-u i koristi sopstvenu rAF petlju; sesiju samo čita (status) i javlja događaje.
 */

const UNUSED_NAMES = ['tmpBuf', 'oldList', 'cache2', '_unused', 'legacy', 'dummy', 'temp1', 'backup', 'stale', 'foo']
const USED_NAMES = ['user', 'config', 'result', 'session', 'items', 'count', 'request', 'state', 'index', 'total']

const COLLECTOR_W = 130
const COLLECTOR_H = 18
const COLLECTOR_SPEED = 760 // px/s
const ITEM_H = 30
const FONT = '600 15px "JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace'
const UNUSED_COLOR = '#c4c7cd'
const DANGER = '#ff4d5e'
const PENALTY = -50

const rand = (min, max) => min + Math.random() * (max - min)
const pick = (list) => list[Math.floor(Math.random() * list.length)]

export default function GarbageCollector({ session, product }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const accent = product?.colors.accent ?? '#fe2857'

    let width = 0
    let height = 0
    const resize = () => {
      const ratio = window.devicePixelRatio || 1
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = width * ratio
      canvas.height = height * ratio
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    const keys = { left: false, right: false }
    const onKey = (down) => (event) => {
      const code = event.code
      if (code === 'ArrowLeft' || code === 'KeyA') keys.left = down
      else if (code === 'ArrowRight' || code === 'KeyD') keys.right = down
      else return
      event.preventDefault()
    }
    const onKeyDown = onKey(true)
    const onKeyUp = onKey(false)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)

    // Statistika se usput šalje sesiji, pa stiže do ekrana sa rezultatom i kada partiju završi tajmer.
    const stats = { collected: 0, wrongCaught: 0, missed: 0 }
    let collectorX = width / 2
    let items = []
    let combo = 0
    let elapsed = 0
    let spawnIn = 0.6
    let flash = 0 // kratki crveni bljesak kada se uhvati pogrešna promenljiva
    let last = performance.now()
    let frame

    const spawn = () => {
      const unused = Math.random() < 0.65
      ctx.font = FONT
      const name = pick(unused ? UNUSED_NAMES : USED_NAMES)
      const w = ctx.measureText(name).width + 28
      // Brzina raste tokom partije.
      const speed = rand(150, 230) + elapsed * 3.2
      items.push({ name, unused, w, x: rand(w / 2 + 10, Math.max(w / 2 + 11, width - w / 2 - 10)), y: -ITEM_H, speed })
    }

    const setCombo = (value) => {
      combo = value
      session.getState().setCombo(value)
    }

    const update = (dt) => {
      const direction = (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
      collectorX = Math.min(width - COLLECTOR_W / 2, Math.max(COLLECTOR_W / 2, collectorX + direction * COLLECTOR_SPEED * dt))

      elapsed += dt
      spawnIn -= dt
      if (spawnIn <= 0) {
        spawn()
        spawnIn = Math.max(0.28, rand(0.5, 0.9) - elapsed * 0.006)
      }

      const collectorTop = height - 36 - COLLECTOR_H
      const remaining = []
      for (const item of items) {
        item.y += item.speed * dt
        const caught =
          item.y + ITEM_H / 2 >= collectorTop &&
          item.y - ITEM_H / 2 <= collectorTop + COLLECTOR_H &&
          Math.abs(item.x - collectorX) < (item.w + COLLECTOR_W) / 2 - 10

        if (caught) {
          if (item.unused) {
            stats.collected++
            setCombo(combo + 1)
            const points = 10 * (1 + Math.floor(combo / 5))
            session.getState().addScore(points, `+${points}`)
            sfx.play('score')
          } else {
            stats.wrongCaught++
            setCombo(0)
            session.getState().addScore(PENALTY, String(PENALTY))
            sfx.play('miss')
            flash = 1
          }
          continue
        }

        if (item.y - ITEM_H / 2 > height) {
          // Propuštena nekorišćena promenljiva prekida combo, korišćena nije problem.
          if (item.unused) {
            stats.missed++
            setCombo(0)
          }
          continue
        }
        remaining.push(item)
      }
      items = remaining
      session.getState().setSummary({ ...stats })
      flash = Math.max(0, flash - dt * 3)
    }

    const draw = () => {
      ctx.clearRect(0, 0, width, height)
      ctx.font = FONT
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      for (const item of items) {
        const left = item.x - item.w / 2
        const top = item.y - ITEM_H / 2
        ctx.save()
        ctx.beginPath()
        ctx.roundRect(left, top, item.w, ITEM_H, 8)
        if (item.unused) {
          // Za hvatanje: svetao okvir u boji proizvoda sa glow-om.
          ctx.shadowColor = accent
          ctx.shadowBlur = 14
          ctx.fillStyle = 'rgba(255,255,255,0.06)'
          ctx.fill()
          ctx.shadowBlur = 0
          ctx.strokeStyle = accent
          ctx.lineWidth = 1.5
          ctx.setLineDash([5, 4])
          ctx.stroke()
          ctx.fillStyle = UNUSED_COLOR
        } else {
          // Opasno: puna crvena pločica.
          ctx.shadowColor = DANGER
          ctx.shadowBlur = 18
          ctx.fillStyle = DANGER
          ctx.fill()
          ctx.fillStyle = '#fff'
        }
        ctx.restore()
        ctx.fillText(item.unused ? item.name : `✕ ${item.name}`, item.x, item.y + 1)
      }

      // Kolektor.
      const top = height - 36 - COLLECTOR_H
      ctx.save()
      ctx.shadowColor = flash > 0 ? '#ff4d4d' : accent
      ctx.shadowBlur = 20 + flash * 16
      ctx.beginPath()
      ctx.roundRect(collectorX - COLLECTOR_W / 2, top, COLLECTOR_W, COLLECTOR_H, 9)
      ctx.fillStyle = flash > 0 ? `rgb(255, ${77 + (1 - flash) * 100}, ${77 + (1 - flash) * 100})` : accent
      ctx.fill()
      ctx.restore()

      // HUD: skor i combo su uvek vidljivi na samom polju.
      const { score, combo: comboNow } = session.getState()
      ctx.save()
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillStyle = 'rgba(223,225,229,0.9)'
      ctx.font = '700 44px "JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace'
      ctx.fillText(String(score), 24, 20)
      if (comboNow > 1) {
        ctx.fillStyle = accent
        ctx.font = FONT
        ctx.fillText(`Combo x${comboNow}`, 26, 72)
      }
      ctx.restore()
    }

    const loop = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      if (session.getState().status === 'running') update(dt)
      draw()
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [session, product])

  return <canvas ref={canvasRef} className="block h-full w-full" />
}
