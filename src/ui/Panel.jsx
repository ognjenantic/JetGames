/** Osnovna površina: zaobljen panel sa tankom ivicom i finim gradijentom; `glow` dodaje sjaj u boji proizvoda. */
export default function Panel({ glow = false, className = '', ...props }) {
  return (
    <div
      className={`rounded-3xl border border-line bg-linear-to-b from-raised/60 to-panel p-8 shadow-2xl shadow-black/40 ${glow ? 'glow-accent' : ''} ${className}`}
      {...props}
    />
  )
}
