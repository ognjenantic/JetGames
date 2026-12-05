import { useCallback, useEffect } from 'react'
import { PRODUCTS } from '../../data/products.js'
import Button from '../../ui/Button.jsx'
import ProductLogo from '../../ui/ProductLogo.jsx'
import { pickProduct } from './pickProduct.js'

const ICON_SIZE = 96
const ICON_GAP = 28
const VISIBLE_ICONS = 3
const WINDOW_HEIGHT = VISIBLE_ICONS * ICON_SIZE + (VISIBLE_ICONS - 1) * ICON_GAP

// Ikone postepeno nestaju ka gornjoj i donjoj ivici, bez okvira oko bubnja.
const FADE_MASK = 'linear-gradient(to bottom, transparent 0%, black 32%, black 68%, transparent 100%)'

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
    <div className="flex flex-col items-center gap-10">
      <div
        className="flex flex-col items-center justify-center overflow-hidden"
        style={{ height: WINDOW_HEIGHT, gap: ICON_GAP, maskImage: FADE_MASK }}
      >
        {PRODUCTS.map((product) => (
          <div key={product.id} className="shrink-0">
            <ProductLogo product={product} size={ICON_SIZE} />
          </div>
        ))}
      </div>
      <Button onClick={spin}>SPIN</Button>
    </div>
  )
}
