import { useAppStore } from '../../app/store.js'
import { PRODUCTS } from '../../data/products.js'
import { getGame } from '../../games/registry.js'
import ProductLogo from '../../ui/ProductLogo.jsx'

/*
 * Brzi meni za testiranje: direktno pokreće igru izabranog proizvoda, bez bubnja i bannera.
 * Prikazuje se samo u razvoju (import.meta.env.DEV), u produkcionom buildu ga nema.
 */
export default function QuickMenu() {
  const playProduct = useAppStore((s) => s.playProduct)

  return (
    <nav className="absolute top-1/2 left-8 flex w-56 -translate-y-1/2 flex-col gap-1 rounded-xl border border-line-strong bg-panel p-2 shadow-2xl shadow-black/50">
      <h2 className="px-2 pb-2 font-mono text-xs text-fg-muted">{'// quick play (dev)'}</h2>
      {PRODUCTS.map((product) => (
        <button
          key={product.id}
          type="button"
          // Bez fokusa posle klika, da Space ne bi ponovo "kliknuo" dugme umesto da zavrti bubanj.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => playProduct(product.id)}
          className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors duration-100 outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ProductLogo product={product} size={28} />
          <span className="flex flex-col">
            <span className="text-[13px] font-semibold">{product.name}</span>
            <span className="font-mono text-xs text-fg-muted">{getGame(product.gameId)?.title}</span>
          </span>
        </button>
      ))}
    </nav>
  )
}
