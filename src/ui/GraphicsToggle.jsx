import { sfx } from '../audio/sfx.js'
import { useGraphicsStore } from '../features/graphics/store.js'

const OPTIONS = [
  { value: 'high', label: 'Puni', title: 'Svi arkadni efekti' },
  { value: 'lite', label: 'Lagani', title: 'Manje efekata, za slabije računare' },
]

/** Prekidač kvaliteta grafike, kao segmentirano dugme u IDE-u (pamti se u localStorage). */
export default function GraphicsToggle({ className = '' }) {
  const quality = useGraphicsStore((s) => s.quality)
  const setQuality = useGraphicsStore((s) => s.setQuality)

  return (
    <div
      role="radiogroup"
      aria-label="Efekti"
      className={`flex items-center gap-2 rounded-lg border border-line-strong bg-panel/85 py-1 pr-1 pl-2.5 text-xs shadow-lg shadow-black/40 ${className}`}
    >
      <span className="text-fg-muted">Efekti</span>
      <div className="flex rounded-md border border-control p-0.5">
        {OPTIONS.map((option) => {
          const active = quality === option.value
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              title={option.title}
              // Bez fokusa posle klika, da Space ne bi ponovo "kliknuo" prekidač umesto bubnja ili igre.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                if (active) return
                setQuality(option.value)
                sfx.play('toggle', { on: option.value === 'high' })
              }}
              className={`h-6 cursor-pointer rounded px-2.5 transition-colors duration-100 outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                active ? 'bg-accent font-semibold text-ink' : 'text-fg-muted hover:bg-raised hover:text-fg'
              }`}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
