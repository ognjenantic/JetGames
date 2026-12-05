import { useCallback, useEffect } from 'react'
import { PRODUCTS } from '../../data/products.js'
import Button from '../../ui/Button.jsx'
import ProductLogo from '../../ui/ProductLogo.jsx'
import { pickProduct } from './pickProduct.js'

/*
 * TODO: prava animacija bubnja (anticipacija, ubrzanje, kočenje, near-miss, bounce, čestice).
 * Ugovor ostaje isti: ishod se bira unapred preko pickProduct(), animacija ga samo "odigra",
 * a na kraju se pozove onResult(product).
 */
export default function SlotReel({ previousId, onResult }) {
  const spin = useCallback(() => onResult(pickProduct(previousId)), [previousId, onResult])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.code !== 'Space' || event.repeat) return
      event.preventDefault()
      spin()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [spin])

  return (
    <div className="flex flex-col items-center gap-8">
      <div className="flex flex-col gap-3 rounded-3xl border border-line bg-panel p-4">
        {PRODUCTS.map((product) => (
          <ProductLogo key={product.id} product={product} size={72} />
        ))}
      </div>
      <Button onClick={spin}>SPIN</Button>
    </div>
  )
}
