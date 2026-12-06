import { useEffect, useRef, useState } from 'react'
import { useAppStore } from '../../app/store.js'
import { PRODUCTS } from '../../data/products.js'
import IconButton from '../../ui/IconButton.jsx'
import { GamepadIcon } from '../../ui/icons.jsx'
import ProductLogo from '../../ui/ProductLogo.jsx'

/*
 * Izbor igre za testiranje: ikonica u gornjoj traci menija otvara popup sa svim proizvodima,
 * a klik odmah pokreće igru izabranog proizvoda, bez bubnja i bannera.
 * Radi u svakom buildu (i na Cloudflare-u), na telefonu i desktopu.
 */
export default function GamePicker() {
  const playProduct = useAppStore((s) => s.playProduct)
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)

  useEffect(() => {
    if (!open) return
    // Dok je popup otvoren, Esc ga zatvara, a Space ne vrti bubanj (capture na window ide pre bubnja).
    const onKeyDown = (event) => {
      if (event.code === 'Escape') {
        event.stopPropagation()
        setOpen(false)
      } else if (event.code === 'Space') {
        event.stopPropagation()
      }
    }
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative">
      <IconButton
        label="Izaberi igru"
        aria-haspopup="menu"
        aria-expanded={open}
        // Bez fokusa posle klika, da Space ne bi ponovo "kliknuo" dugme umesto da zavrti bubanj.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen((v) => !v)}
        className={open ? 'bg-white/[0.09] text-fg' : ''}
      >
        <GamepadIcon />
      </IconButton>

      {open && (
        <nav
          role="menu"
          aria-label="Izaberi igru"
          className="absolute top-full right-0 z-30 mt-1.5 flex max-h-[calc(var(--app-height,100dvh)-5rem)] w-56 animate-pop-in flex-col gap-0.5 overflow-y-auto rounded-xl border border-line-strong bg-panel p-1.5 shadow-2xl shadow-black/50"
        >
          <h2 className="px-2 pt-1 pb-1.5 font-mono text-xs text-fg-muted">{'// izaberi igru'}</h2>
          {PRODUCTS.map((product) => (
            <button
              key={product.id}
              type="button"
              role="menuitem"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setOpen(false)
                playProduct(product.id)
              }}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors duration-100 outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-primary active:bg-selection"
            >
              <ProductLogo product={product} size={28} />
              <span className="text-[13px] font-semibold">{product.name}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}
