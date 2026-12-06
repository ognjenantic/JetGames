import { networkInterfaces } from 'node:os'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/*
 * IPv4 adresa računara u lokalnoj mreži (Wi-Fi/Ethernet), za QR kod u razvoju:
 * telefon na istoj mreži ne može da otvori localhost, ali može ovu adresu.
 * Preskaču se virtuelni adapteri (WSL, Hyper-V, VirtualBox, VPN), prednost ima 192.168.x.x.
 */
function lanAddress() {
  const virtual = /vEthernet|WSL|Hyper-V|VirtualBox|VMware|docker|tailscale|zerotier|utun|vpn/i
  const candidates = Object.entries(networkInterfaces())
    .filter(([name]) => !virtual.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((net) => net.family === 'IPv4' && !net.internal)
    .map((net) => net.address)
    .filter((ip) => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip))
  return candidates.find((ip) => ip.startsWith('192.168.')) ?? candidates[0] ?? ''
}

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  // Dev server je dostupan i sa telefona u istoj mreži (npr. http://192.168.1.20:5173).
  // /api (globalni leaderboard) ide na `npm run dev:api` (wrangler pages dev sa lokalnom D1 bazom).
  // Bez njega aplikacija radi, a leaderboard je samo offline.
  server: { host: true, proxy: { '/api': 'http://localhost:8788' } },
  define: {
    // Samo u razvoju; produkcioni build ne zna (i ne treba da zna) adresu računara.
    'import.meta.env.VITE_LAN_HOST': JSON.stringify(command === 'serve' ? lanAddress() : ''),
  },
}))
