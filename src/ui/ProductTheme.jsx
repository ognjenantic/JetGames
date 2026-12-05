/** Postavlja akcenat proizvoda za sve ispod sebe (vidi `@theme inline` u index.css). */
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
    <div className={className} style={style}>
      {children}
    </div>
  )
}
