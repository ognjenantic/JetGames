import QRCode from 'qrcode'
import { useMemo } from 'react'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/*
 * Adresa na koju vodi QR kod:
 * 1. VITE_SITE_URL (u .env.local ili u Cloudflare Pages podešavanjima), ako je zadata;
 * 2. u razvoju na localhost-u: LAN adresa računara (VITE_LAN_HOST iz vite.config.js) sa istim
 *    portom, jer telefon ne može da otvori localhost, a na istoj Wi-Fi mreži može ovu adresu;
 * 3. inače adresa sa koje je stranica otvorena (na Cloudflare-u je to sam sajt).
 */
function siteUrl() {
  const configured = import.meta.env.VITE_SITE_URL
  if (configured) return configured.replace(/\/$/, '')
  const { protocol, hostname, port, origin } = window.location
  const lan = import.meta.env.VITE_LAN_HOST
  if (LOCAL_HOSTS.has(hostname) && lan) return `${protocol}//${lan}${port ? `:${port}` : ''}`
  return origin
}

const SITE_URL = siteUrl()
// Kod koji vodi na localhost telefon ne može da otvori: tada se ispod koda piše upozorenje.
const UNREACHABLE = LOCAL_HOSTS.has(new URL(SITE_URL).hostname)

// Svetli okvir oko koda od 4 modula (po standardu); bez njega neki telefoni ne prepoznaju kod.
const QUIET = 4

/** Moduli QR koda kao jedna SVG putanja: svaki tamni modul je kvadrat 1x1. */
function qrPath(text) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' })
  const { size, data } = modules
  let d = ''
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (data[y * size + x]) d += `M${x + QUIET} ${y + QUIET}h1v1h-1z`
    }
  }
  return { d, size: size + QUIET * 2 }
}

/**
 * QR kod koji vodi na sajt (desno od bubnja u meniju) u neon kartici u boji izvučenog proizvoda.
 * Sam kod je čisto crn na belom, sa punim svetlim okvirom: tako ga kamere telefona najbrže čitaju.
 */
export default function SiteQr({ className = '' }) {
  const { d, size } = useMemo(() => qrPath(SITE_URL), [])
  const label = SITE_URL.replace(/^https?:\/\//, '')

  return (
    <figure className={`flex w-48 flex-col items-center gap-3 ${className}`}>
      <a
        href={SITE_URL}
        target="_blank"
        rel="noreferrer"
        className="neon-frame relative block rounded-2xl border border-line-strong bg-panel/70 p-2.5"
        aria-label={`Otvori ${SITE_URL}`}
        // Bez fokusa posle klika, da Space ne bi otvorio link umesto da zavrti bubanj.
        onMouseDown={(event) => event.preventDefault()}
      >
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="block h-40 w-40 rounded-lg"
          shapeRendering="crispEdges"
          role="img"
          aria-label={`QR kod: ${SITE_URL}`}
        >
          <rect width={size} height={size} fill="#ffffff" />
          <path d={d} fill="#000000" />
        </svg>
      </a>
      <figcaption className="flex max-w-full flex-col items-center gap-1 text-center">
        <span className="arcade-text text-[10px] whitespace-nowrap">Skeniraj i igraj</span>
        <span className="max-w-full truncate font-mono text-[11px] text-fg-muted">{label}</span>
        {UNREACHABLE && (
          <span className="font-mono text-[10px] text-danger">telefon ne može da otvori localhost</span>
        )}
      </figcaption>
    </figure>
  )
}
