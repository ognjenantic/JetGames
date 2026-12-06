import { useAppStore } from '../app/store.js'
import SiteQr from '../features/share/SiteQr.jsx'
import Button from '../ui/Button.jsx'
import Panel from '../ui/Panel.jsx'

/*
 * Ekran sa QR kodom ka sajtu (iz menija, ikonica pored leaderboard-a): igrač skenira kod sa
 * kabineta i igra na svom telefonu. Na niskom ekranu (telefon položeno) kod je levo, tekst desno.
 */
export default function ShareScreen() {
  const goToMenu = useAppStore((s) => s.goToMenu)

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-md animate-screen-in items-center px-4 py-16 md:p-8 short:max-w-2xl short:py-4">
        <Panel
          neon
          className="flex w-full animate-pop-in flex-col items-center gap-6 text-center short:flex-row short:gap-8 short:text-left"
        >
          <SiteQr className="short:w-auto short:shrink-0" />
          <div className="flex flex-col items-center gap-5 short:items-start">
            <div className="flex flex-col gap-2">
              <p className="arcade-text text-[11px]">
                <span className="glow-fill">Skeniraj i igraj</span>
              </p>
              <h1 className="glitch-in text-2xl font-bold tracking-tight">Igraj na telefonu</h1>
              <p className="text-sm text-fg-muted">Uperi kameru telefona u kod i otvori kabinet u browseru.</p>
            </div>
            <Button variant="ghost" onClick={goToMenu} autoFocus>
              Nazad
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  )
}
