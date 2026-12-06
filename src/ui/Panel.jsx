/**
 * Osnovna površina u stilu IDE dijaloga/popup-a: ravna Gray2 pozadina, tanka Gray4 ivica, radijus 12.
 * `glow` dodaje blagi sjaj u boji proizvoda, `neon` živu neon ivicu u gradijentu proizvoda.
 */
export default function Panel({ glow = false, neon = false, className = '', ...props }) {
  return (
    <div
      className={`rounded-xl border border-line-strong bg-panel p-5 shadow-2xl shadow-black/50 sm:p-7 ${glow ? 'glow-accent' : ''} ${neon ? 'neon-frame relative' : ''} ${className}`}
      {...props}
    />
  )
}
