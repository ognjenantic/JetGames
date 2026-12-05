/** Ikonica tastera, u stilu prečica iz IDE-a. */
export default function Kbd({ children }) {
  return (
    <kbd className="rounded-lg border border-line border-b-2 bg-raised px-2.5 py-1 font-mono text-xs font-semibold text-fg shadow-sm">
      {children}
    </kbd>
  )
}
