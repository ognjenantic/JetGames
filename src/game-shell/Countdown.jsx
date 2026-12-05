import { useEffect, useState } from 'react'
import { sfx } from '../audio/sfx.js'

// Boja broja ide kroz gradijent proizvoda: 3 = from, 2 = via, 1 = to, GO = akcenat.
const COLORS = ['var(--accent)', 'var(--accent-to)', 'var(--accent-via)', 'var(--accent-from)']
const GO_HOLD = 450 // ms koliko GO! stoji pre početka igre

export default function Countdown({ from = 3, onDone }) {
  const [count, setCount] = useState(from)

  useEffect(() => {
    sfx.play(count > 0 ? 'countdown' : 'go', { n: count })
    if (count === 0) {
      const timer = setTimeout(onDone, GO_HOLD)
      return () => clearTimeout(timer)
    }
    const timer = setTimeout(() => setCount(count - 1), 1000)
    return () => clearTimeout(timer)
  }, [count, onDone])

  const color = COLORS[Math.min(count, COLORS.length - 1)]

  return (
    <div className="absolute inset-0 z-10 grid place-items-center overflow-hidden bg-ink/60 backdrop-blur-sm">
      <div key={count} className="relative grid place-items-center" style={{ '--num-color': color }}>
        <span aria-hidden="true" className="shockwave" style={{ '--wave-color': color, '--wave-size': '14rem' }} />
        <span className="countdown-num">{count > 0 ? count : 'GO!'}</span>
      </div>
      {count === 0 && <span key="go" aria-hidden="true" className="screen-flash" />}
    </div>
  )
}
