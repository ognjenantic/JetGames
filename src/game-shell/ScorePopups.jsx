import { useStore } from 'zustand'

/** Kratke iskakuće oznake ("+100", "Combo x3"). Svaka se sama uklanja kad joj se završi animacija. */
export default function ScorePopups({ session }) {
  const popups = useStore(session, (s) => s.popups)
  const { dismissPopup } = session.getState()

  return (
    <div className="pointer-events-none absolute inset-x-0 top-6 flex flex-col items-center gap-1">
      {popups.map((popup) => (
        <span
          key={popup.id}
          onAnimationEnd={() => dismissPopup(popup.id)}
          className={`animate-float-up font-mono text-xl font-bold ${popup.tone === 'danger' ? 'text-danger' : 'text-accent'}`}
        >
          {popup.text}
        </span>
      ))}
    </div>
  )
}
