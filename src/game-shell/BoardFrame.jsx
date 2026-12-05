import { useEffect, useRef } from 'react'
import { useStore } from 'zustand'
import { sfx } from '../audio/sfx.js'

// Combo bez metra (igra javlja samo broj): FEVER na ovoliko zaredom.
const FEVER_COMBO = 20

const clamp01 = (value) => Math.max(0, Math.min(1, value))

/** 0..1: koliko je igrač "zagrejan". Sa metrom po množiocu (x1 → x3), inače po broju combo-a. */
function heatOf(combo, meter) {
  if (meter) return clamp01(((meter.multiplier ?? 1) - 1) / 2)
  return clamp01(combo / FEVER_COMBO)
}

/*
 * Okvir table za sve igre: neon ivica u gradijentu proizvoda koja jača sa combo-om,
 * FEVER (najveći množilac), efekti iz sesije (`effect`: udarac, sjaj ivice, bljesak)
 * i crvena vinjeta poslednjih 10 s. Igra se ne dira; sve ide preko sesije.
 */
export default function BoardFrame({ session, children }) {
  const ref = useRef(null)
  const status = useStore(session, (s) => s.status)
  const effect = useStore(session, (s) => s.effect)
  const urgent = useStore(session, (s) => Math.ceil(s.timeLeft) <= 10)
  const heat = useStore(session, (s) => heatOf(s.combo, s.meter))
  const running = status === 'running'
  const fever = running && heat >= 1

  // Ulazak u FEVER se čuje jednom.
  const wasFever = useRef(false)
  useEffect(() => {
    if (fever && !wasFever.current) sfx.play('fever')
    wasFever.current = fever
  }, [fever])

  // Udarac: klasa se skida i ponovo dodaje, da bi se animacija pokrenula i kad je prethodna u toku.
  useEffect(() => {
    const el = ref.current
    if (!el || effect?.kind !== 'shake') return
    el.style.setProperty('--shake', `${effect.strength}px`)
    el.classList.remove('fx-shake')
    void el.offsetWidth
    el.classList.add('fx-shake')
  }, [effect])

  const showEdge = effect && (effect.kind === 'edge' || effect.kind === 'shake')

  return (
    <div
      ref={ref}
      className={`neon-frame relative isolate h-full rounded-xl ${fever ? 'neon-fever' : ''}`}
      style={{ '--neon-heat': heat }}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && event.animationName === 'board-shake') {
          event.currentTarget.classList.remove('fx-shake')
        }
      }}
    >
      <div className="relative h-full overflow-hidden rounded-xl border border-line-strong bg-panel">
        {children}
        {showEdge && (
          <span key={effect.id} aria-hidden="true" className={`fx-edge ${effect.tone === 'danger' ? 'fx-edge-danger' : ''}`} />
        )}
        {effect?.kind === 'flash' && (
          <span key={effect.id} aria-hidden="true" className="screen-flash screen-flash-soft" />
        )}
        {running && urgent && <span aria-hidden="true" className="danger-vignette" />}
        {fever && (
          <span className="fever-badge pointer-events-none absolute top-3 left-1/2 z-[8] -translate-x-1/2 rounded-full px-3 py-0.5 font-mono text-xs font-extrabold tracking-[0.3em] text-ink">
            FEVER
          </span>
        )}
      </div>
    </div>
  )
}
