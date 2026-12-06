import { useLayoutEffect, useRef } from 'react'
import { useStore } from 'zustand'
import { HeartIcon } from '../ui/icons.jsx'

// Pravci iskri za velike nagrade (8 zraka, fiksno, bez nasumičnosti u renderu).
const SPARKS = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2 + Math.PI / 8
  return { dx: Math.cos(angle) * 70, dy: Math.sin(angle) * 46 }
})

/**
 * Arkadne iskakuće oznake na mestu koje je igra zadala (`at`), sa udarcem, nagibom i sjajem.
 * Oznake bez mesta crta `EventDock` uz ivicu table, da ne bi zaklanjale igru.
 * Stil po igri bira `variant` (klasa `score-popup-<variant>`).
 * Sloj pokriva tablu igre; svaka oznaka se sama uklanja kad joj se završi animacija.
 */
export default function ScorePopups({ session, variant }) {
  const popups = useStore(session, (s) => s.popups)
  const layerRef = useRef(null)

  return (
    <div ref={layerRef} className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
      {popups
        .filter((popup) => popup.client)
        .map((popup) => (
          <Popup key={popup.id} popup={popup} layerRef={layerRef} session={session} variant={popup.variant ?? variant} />
        ))}
    </div>
  )
}

// Najmanji razmak oznake u doku od ivice table (px).
const DOCK_EDGE_GAP = 6

/**
 * Jedna oznaka. Bez `client` mesta stoji na procentima roditelja (x iz oznake, `y` iz doka),
 * pomerena tako da cela stane u širinu roditelja (duga oznaka na uskom ekranu).
 * `maxSize` ograničava veličinu (u doku oznaka ne sme da naraste preko table).
 */
export function Popup({ popup, layerRef = null, y = popup.y, session, variant, maxSize = Infinity }) {
  const ref = useRef(null)

  // Mesto se računa pre prvog crtanja: koordinate prozora u koordinate sloja, ili procenti
  // doka u piksele, sa oznakom celom unutar roditelja.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (popup.client) {
      if (!layerRef?.current) return
      const rect = layerRef.current.getBoundingClientRect()
      const x = Math.min(Math.max(popup.x - rect.left, 60), rect.width - 60)
      const top = Math.min(Math.max(popup.y - rect.top, 30), rect.height - 20)
      el.style.left = `${x}px`
      el.style.top = `${top}px`
      return
    }
    const width = el.parentElement?.clientWidth ?? 0
    const half = (el.lastElementChild?.offsetWidth ?? 0) / 2 + DOCK_EDGE_GAP
    if (width <= 0) return
    const x = half * 2 >= width ? width / 2 : Math.min(Math.max((popup.x / 100) * width, half), width - half)
    el.style.left = `${x}px`
  }, [popup, layerRef])

  const tone = popup.tone === 'danger' ? 'score-popup-danger' : 'score-popup-accent'

  return (
    <div
      ref={ref}
      className="absolute"
      style={{
        left: popup.client ? 0 : `${popup.x}%`,
        top: popup.client ? 0 : `${y}%`,
        '--popup-rotate': `${popup.rotate}deg`,
        '--popup-drift': `${popup.drift}px`,
        '--popup-size': Math.min(popup.size, maxSize),
      }}
    >
      {popup.burst &&
        popup.tone !== 'danger' &&
        SPARKS.map((spark, i) => (
          <span
            key={i}
            className="popup-spark"
            style={{ '--spark-x': `${spark.dx * popup.size}px`, '--spark-y': `${spark.dy * popup.size}px` }}
          />
        ))}
      <span
        onAnimationEnd={(event) => event.target === event.currentTarget && session.getState().dismissPopup(popup.id)}
        className={`score-popup ${tone} ${variant ? `score-popup-${variant}` : ''}`}
      >
        <span className="glow-fill">
          {popup.text}
          {popup.icon === 'heart' && <HeartIcon className="score-popup-icon" />}
          {popup.sub && <small className="score-popup-sub">{popup.sub}</small>}
        </span>
      </span>
    </div>
  )
}
