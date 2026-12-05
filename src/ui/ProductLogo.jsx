/** Zvanični logo iz src/assets/logos/<id>.svg; dok fajla nema, pločica sa inicijalima. */
export default function ProductLogo({ product, size = 64 }) {
  if (product.logo) {
    return <img src={product.logo} alt={product.name} width={size} height={size} />
  }
  return (
    <div
      aria-label={product.name}
      className="grid place-items-center rounded-xl border border-line bg-raised font-mono font-bold text-fg-muted"
      style={{ width: size, height: size, fontSize: size * 0.35 }}
    >
      {product.short}
    </div>
  )
}
