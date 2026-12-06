import { useEffect } from 'react'
import { useStore } from 'zustand'
import { sfx } from '../audio/sfx.js'
import { useHeat } from './heat.js'
import { Popup } from './ScorePopups.jsx'

// U doku oznaka ne raste kao na sredini table (najviše x1.1 osnovne veličine).
const DOCK_POPUP_SIZE = 1.1
const EDGES = ['top', 'bottom']
// Visina reda u traci oznaka (procenti trake): red 0 je uz ivicu (ili najavu), red 1 bliže sredini.
const ROW_Y = { top: [30, 76], bottom: [70, 24] }

/*
 * Dok za najave i oznake bez zadatog mesta: traka uz gornju ili donju ivicu table,
 * da „Wave očišćen“, „x2“ ili „Chain x3“ ne zaklanjaju igru na sredini table.
 * Najava je kompaktna traka tik uz ivicu, a odmah do nje (ka sredini) je traka u kojoj
 * oznake iskaču razbacane vodoravno, u dva reda (red bira sesija). Ivicu svake najave i oznake bira sesija (`dockEdge`)
 * u trenutku kad nastane. `inset` (klase iz `scoring.dockInset`) sužava dok, npr. da ne ide
 * preko bočnog panela igre.
 */
export default function EventDock({ session, variant, inset = '' }) {
  const announcement = useStore(session, (s) => s.announcement)
  const popups = useStore(session, (s) => s.popups)
  const { fever } = useHeat(session)
  const id = announcement?.id
  const danger = announcement?.tone === 'danger'
  const sound = announcement?.sound !== false

  // Svaka nova najava ulazi sa "whoosh" zvukom (crvena silazno), osim kad igra pušta svoj.
  useEffect(() => {
    if (id !== undefined && sound) sfx.play('announce', { danger })
  }, [id, danger, sound])

  return EDGES.map((edge) => {
    const own = popups.filter((popup) => popup.dock === edge)
    const shown = announcement?.edge === edge ? announcement : null
    if (!shown && own.length === 0) return null
    const top = edge === 'top'
    return (
      <div
        key={edge}
        className={`pointer-events-none absolute right-0 left-0 z-[6] ${inset} flex items-center px-2 ${
          top ? `top-0 flex-col ${fever ? 'pt-9' : 'pt-2'}` : 'bottom-0 flex-col-reverse pb-2'
        }`}
      >
        {shown && (
          <div
            key={shown.id}
            onAnimationEnd={(event) =>
              event.target === event.currentTarget && session.getState().dismissAnnouncement(shown.id)
            }
            className={`announcement ${top ? 'announcement-top' : 'announcement-bottom'} ${
              shown.tone === 'danger' ? 'announcement-danger' : ''
            }`}
          >
            <span className="announcement-title">
              <span className="glow-fill">{shown.title}</span>
            </span>
            {shown.sub && <span className="announcement-sub">{shown.sub}</span>}
          </div>
        )}
        <div className="dock-lane relative h-20 w-full shrink-0 sm:h-24 lg:h-28 short:h-16">
          {own.map((popup) => (
            <Popup
              key={popup.id}
              popup={popup}
              y={ROW_Y[edge][popup.row ?? 0]}
              session={session}
              variant={popup.variant ?? variant}
              maxSize={DOCK_POPUP_SIZE}
            />
          ))}
        </div>
      </div>
    )
  })
}
