import { useLayoutEffect, useRef } from 'react'
import { useStore } from 'zustand'
import { HeartIcon } from '../ui/icons.jsx'

// Pravci iskri za velike nagrade (8 zraka, fiksno, bez nasumičnosti u renderu).
const SPARKS = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2 + Math.PI / 8
  return { dx: Math.cos(angle) * 70, dy: Math.sin(angle) * 46 }
})

/**
 * Arkadne iskakuće oznake: razbacane po sredini table ili na mestu koje je igra zadala
 * (`at`), sa udarcem, nagibom i sjajem. Stil po igri bira `variant` (klasa `score-popup-<variant>`).
 * Sloj pokriva tablu igre; svaka oznaka se sama uklanja kad joj se završi animacija.
 */
export default function ScorePopups({ session, variant }) {
  const popups = useStore(session, (s) => s.popups)
  const layerRef = useRef(null)

  return (
    <div ref={layerRef} className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
      {popups.map((popup) => (
        <Popup key={popup.id} popup={popup} layerRef={layerRef} session={session} variant={popup.variant ?? variant} />
      ))}
    </div>
  )
}

function Popup({ popup, layerRef, session, variant }) {
  const ref = useRef(null)

  // Mesto zadato u koordinatama prozora prevodi se u koordinate sloja pre prvog crtanja.
  useLayoutEffect(() => {
    if (!popup.client || !layerRef.current || !ref.current) return
    const rect = layerRef.current.getBoundingClientRect()
    const x = Math.min(Math.max(popup.x - rect.left, 60), rect.width - 60)
    const y = Math.min(Math.max(popup.y - rect.top, 30), rect.height - 20)
    ref.current.style.left = `${x}px`
    ref.current.style.top = `${y}px`
  }, [popup, layerRef])

  const tone = popup.tone === 'danger' ? 'score-popup-danger' : 'score-popup-accent'

  return (
    <div
      ref={ref}
      className="absolute"
      style={{
        left: popup.client ? 0 : `${popup.x}%`,
        top: popup.client ? 0 : `${popup.y}%`,
        '--popup-rotate': `${popup.rotate}deg`,
        '--popup-drift': `${popup.drift}px`,
        '--popup-size': popup.size,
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
        {popup.text}
        {popup.icon === 'heart' && <HeartIcon className="score-popup-icon" />}
        {popup.sub && <small className="score-popup-sub">{popup.sub}</small>}
      </span>
    </div>
  )
}
