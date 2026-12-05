/** Ikonica tastera, u stilu prečica iz IDE-a. */
export default function Kbd({ children }) {
  return (
    <kbd className="rounded-md border border-line bg-raised px-2 py-1 font-mono text-xs text-fg">
      {children}
    </kbd>
  )
}
