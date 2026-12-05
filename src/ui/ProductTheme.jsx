/**
 * Postavlja akcenat proizvoda za sve ispod sebe (vidi `@theme inline` u index.css).
 * Promena proizvoda se animira (klasa `product-theme`, registrovane `@property` promenljive).
 */
export default function ProductTheme({ product, className = '', children }) {
  const style = product
    ? {
        '--accent': product.colors.accent,
        '--accent-from': product.colors.from,
        '--accent-via': product.colors.via,
        '--accent-to': product.colors.to,
      }
    : undefined

  return (
    <div className={`product-theme ${className}`} style={style}>
      {children}
    </div>
  )
}
