/** Ikonica tastera, kao prečice u IDE popup-ima: mala ravna pločica sa mono tekstom. */
export default function Kbd({ children }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-control bg-ink px-1.5 font-mono text-xs text-fg">
      {children}
    </kbd>
  )
}
