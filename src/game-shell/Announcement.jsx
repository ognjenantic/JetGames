import { useEffect } from 'react'
import { useStore } from 'zustand'
import { sfx } from '../audio/sfx.js'

/** Velika najava preko sredine table ("Runda očišćena", "25 zaredom"); sama nestaje. */
export default function Announcement({ session }) {
  const announcement = useStore(session, (s) => s.announcement)
  const id = announcement?.id
  const danger = announcement?.tone === 'danger'

  // Svaka nova najava ulazi sa "whoosh" zvukom (crvena silazno).
  useEffect(() => {
    if (id !== undefined) sfx.play('announce', { danger })
  }, [id, danger])

  if (!announcement) return null
  const { title, sub, tone } = announcement

  return (
    <div className="pointer-events-none absolute inset-0 z-[6] grid place-items-center overflow-hidden">
      <div
        key={id}
        onAnimationEnd={(event) =>
          event.target === event.currentTarget && session.getState().dismissAnnouncement(id)
        }
        className={`announcement ${tone === 'danger' ? 'announcement-danger' : ''}`}
      >
        <span className="announcement-title">{title}</span>
        {sub && <span className="announcement-sub">{sub}</span>}
      </div>
    </div>
  )
}
