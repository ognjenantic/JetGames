import { setAudioSetting } from '../audio/engine.js'
import { sfx } from '../audio/sfx.js'
import { useAudioSettings } from '../audio/useAudioSettings.js'
import IconButton from './IconButton.jsx'
import { MusicIcon, SpeakerIcon } from './icons.jsx'

/** Dva prekidača u toolbar-u: muzika i zvučni efekti (pamte se u localStorage). */
export default function AudioControls({ className = '' }) {
  const { music, sfx: effects } = useAudioSettings()

  const toggle = (key, value) => {
    // Zvuk prekidača se čuje i kada se efekti upravo uključuju.
    setAudioSetting(key, value)
    sfx.play('toggle', { on: value })
  }

  return (
    <div className={`flex items-center gap-0.5 ${className}`}>
      <IconButton
        label={music ? 'Isključi muziku' : 'Uključi muziku'}
        aria-pressed={music}
        sound={null}
        // Bez fokusa posle klika, da Space ne bi ponovo "kliknuo" dugme umesto igre ili bubnja.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => toggle('music', !music)}
        className={music ? '' : 'text-fg-unused'}
      >
        <MusicIcon off={!music} />
      </IconButton>
      <IconButton
        label={effects ? 'Isključi zvučne efekte' : 'Uključi zvučne efekte'}
        aria-pressed={effects}
        sound={null}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => toggle('sfx', !effects)}
        className={effects ? '' : 'text-fg-unused'}
      >
        <SpeakerIcon off={!effects} />
      </IconButton>
    </div>
  )
}
