/**
 * Pozadina kabineta: aurora mrlje u bojama proizvoda, mreža tačkica (kao na jetbrains.com)
 * preko koje povremeno pređe talas svetla u boji proizvoda, plus CRT scanline preko svega.
 * `dim` je za ekran igre: pozadina se priguši i nema talasa, da ne smeta tabli.
 * Stilovi su u index.css (`.arcade-backdrop`, `.aurora`, `.backdrop-dots`, `.crt`).
 */
export default function ArcadeBackdrop({ dim = false }) {
  return (
    <>
      <div aria-hidden="true" className="arcade-backdrop" data-dim={dim}>
        <div className="aurora aurora-1" />
        <div className="aurora aurora-2" />
        <div className="aurora aurora-3" />
        <div className="backdrop-dots" />
      </div>
      <div aria-hidden="true" className="crt" />
    </>
  )
}
