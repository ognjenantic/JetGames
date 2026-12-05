/**
 * Osnovna površina u stilu IDE dijaloga/popup-a: ravna Gray2 pozadina, tanka Gray4 ivica, radijus 12.
 * `glow` dodaje blagi sjaj u boji proizvoda.
 */
export default function Panel({ glow = false, className = '', ...props }) {
  return (
    <div
      className={`rounded-xl border border-line-strong bg-panel p-7 shadow-2xl shadow-black/50 ${glow ? 'glow-accent' : ''} ${className}`}
      {...props}
    />
  )
}
