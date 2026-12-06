import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Telefon: visina aplikacije je vidljivi deo ekrana (bez trake browsera i sistemske tastature).
// Na iOS-u tastatura ne smanjuje prozor, samo visualViewport, pa se visina čita odatle.
const viewport = window.visualViewport
if (viewport) {
  const syncHeight = () => {
    document.documentElement.style.setProperty('--app-height', `${Math.round(viewport.height)}px`)
    // iOS pri fokusu polja ponekad pomeri stranu nagore; aplikacija je uvek ceo ekran.
    if (window.scrollY !== 0) window.scrollTo(0, 0)
  }
  viewport.addEventListener('resize', syncHeight)
  syncHeight()
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
