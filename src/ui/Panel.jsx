/** Osnovna površina: zaobljen panel sa tankom ivicom; `glow` dodaje sjaj u boji proizvoda. */
export default function Panel({ glow = false, className = '', ...props }) {
  return (
    <div
      className={`rounded-2xl border border-line bg-panel p-8 ${glow ? 'glow-accent' : ''} ${className}`}
      {...props}
    />
  )
}
