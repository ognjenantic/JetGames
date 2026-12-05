const SPARK_COLORS = ['var(--accent-from)', 'var(--accent-via)', 'var(--accent-to)', '#ffffff']

/**
 * Arkadna proslava iz centra roditelja (roditelj mora biti `relative`): prstenovi koji se šire
 * i iskre u bojama gradijenta proizvoda. Koriste je bubanj, banner i ekran sa rezultatom.
 * Stilovi: `.record-ring`, `.record-spark` u index.css.
 */
export default function Burst({ sparks = 18, distance = 150, rings = 2, flatten = 0.7, className = '' }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${className}`}>
      {Array.from({ length: rings }, (_, i) => (
        <span
          key={`ring-${i}`}
          className="record-ring"
          style={{
            animationDelay: `${i * 0.18}s`,
            borderColor: i % 2 ? 'var(--accent-to)' : 'var(--accent)',
          }}
        />
      ))}
      {Array.from({ length: sparks }, (_, i) => {
        const angle = (i / sparks) * Math.PI * 2
        const reach = i % 2 === 0 ? distance : distance * 0.7
        return (
          <span
            key={i}
            className="record-spark"
            style={{
              '--spark-x': `${Math.cos(angle) * reach}px`,
              '--spark-y': `${Math.sin(angle) * reach * flatten}px`,
              background: SPARK_COLORS[i % SPARK_COLORS.length],
              animationDelay: `${(i % 3) * 40}ms`,
            }}
          />
        )
      })}
    </div>
  )
}
