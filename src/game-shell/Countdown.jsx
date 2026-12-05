import { useEffect, useState } from 'react'
import { sfx } from '../audio/sfx.js'

export default function Countdown({ from = 3, onDone }) {
  const [count, setCount] = useState(from)

  useEffect(() => {
    sfx.play(count > 0 ? 'countdown' : 'go')
    if (count === 0) {
      onDone()
      return
    }
    const timer = setTimeout(() => setCount(count - 1), 1000)
    return () => clearTimeout(timer)
  }, [count, onDone])

  return (
    <div className="absolute inset-0 grid place-items-center bg-ink/60 backdrop-blur-sm">
      <span key={count} className="animate-pop-in font-mono text-9xl font-bold text-accent">
        {count}
      </span>
    </div>
  )
}
