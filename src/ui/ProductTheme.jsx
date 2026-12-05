/**
 * Postavlja akcenat proizvoda za sve ispod sebe (vidi `@theme inline` u index.css).
 * Promena proizvoda se animira (klasa `product-theme`, registrovane `@property` promenljive).
 * `animated={false}` isključuje prelaz (npr. ikone u bubnju, koje se stalno montiraju i pomeraju).
 */
export default function ProductTheme({ product, className = '', animated = true, children }) {
  const style = product
    ? {
        '--accent': product.colors.accent,
        '--accent-from': product.colors.from,
        '--accent-via': product.colors.via,
        '--accent-to': product.colors.to,
      }
    : undefined

  return (
    <div className={animated ? `product-theme ${className}` : className} style={style}>
      {children}
    </div>
  )
}
