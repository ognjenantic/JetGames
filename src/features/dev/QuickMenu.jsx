import { useAppStore } from '../../app/store.js'
import { PRODUCTS } from '../../data/products.js'
import ProductLogo from '../../ui/ProductLogo.jsx'

/*
 * Brzi meni za testiranje: direktno pokreće igru izabranog proizvoda, bez bubnja i bannera.
 * Prikazuje se samo u razvoju (import.meta.env.DEV), u produkcionom buildu ga nema.
 * Ispod lg (telefon, tablet) je uska kolona samo sa logotipima uz levu ivicu, da ne pokrije bubanj.
 */
export default function QuickMenu() {
  const playProduct = useAppStore((s) => s.playProduct)

  return (
    <nav className="absolute top-1/2 left-1 z-10 flex -translate-y-1/2 flex-col gap-0.5 rounded-xl border border-line-strong bg-panel/90 p-1 shadow-2xl shadow-black/50 sm:left-3 lg:left-8 lg:w-56 lg:gap-1 lg:bg-panel lg:p-2">
      <h2 className="hidden px-2 pb-2 font-mono text-xs text-fg-muted lg:block">{'// quick play (dev)'}</h2>
      {PRODUCTS.map((product) => (
        <button
          key={product.id}
          type="button"
          // Bez fokusa posle klika, da Space ne bi ponovo "kliknuo" dugme umesto da zavrti bubanj.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => playProduct(product.id)}
          title={product.name}
          className="flex cursor-pointer items-center gap-3 rounded-md p-1 text-left lg:px-2 lg:py-1.5 transition-colors duration-100 outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ProductLogo product={product} size={28} />
          <span className="hidden text-[13px] font-semibold lg:inline">{product.name}</span>
        </button>
      ))}
    </nav>
  )
}
