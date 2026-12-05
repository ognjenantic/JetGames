/**
 * Pozadina kabineta: aurora mrlje u bojama proizvoda, fina IDE mreža, neon horizont i
 * "pod" od mreže koji klizi ka gledaocu, plus CRT scanline preko svega.
 * `dim` je za ekran igre: pozadina se priguši i nema poda, da ne smeta tabli.
 * Stilovi su u index.css (`.arcade-backdrop`, `.aurora`, `.arcade-floor`, `.crt`).
 */
export default function ArcadeBackdrop({ dim = false }) {
  return (
    <>
      <div aria-hidden="true" className="arcade-backdrop" data-dim={dim}>
        <div className="aurora aurora-1" />
        <div className="aurora aurora-2" />
        <div className="aurora aurora-3" />
        <div className="arcade-horizon" />
        <div className="arcade-floor" />
      </div>
      <div aria-hidden="true" className="crt" />
    </>
  )
}
