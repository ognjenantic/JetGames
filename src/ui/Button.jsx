import { sfx } from '../audio/sfx.js'

/*
 * Dugme po New UI Dark temi: ravno, radijus 8, bez gradijenta i pomeranja na hover.
 * `primary` je glavno dugme u boji izvučenog proizvoda, sa sjajem i odsjajem koji povremeno pređe preko njega; `ghost` je obično IDE dugme.
 * `sound` je zvuk klika (null = bez zvuka, kada akcija ima svoj zvuk); hover ima tih "tik".
 */
const VARIANTS = {
  primary:
    'btn-shine relative overflow-hidden border border-accent bg-accent font-semibold text-ink glow-button hover:brightness-110 active:brightness-90',
  ghost: 'border border-control bg-panel text-fg hover:bg-raised active:bg-line-strong',
}

const SIZES = {
  md: 'h-9 px-5 text-[13px]',
  lg: 'h-11 px-7 text-[15px]',
}

export default function Button({
  variant = 'primary',
  size = 'md',
  sound = 'click',
  className = '',
  onClick,
  onPointerEnter,
  ...props
}) {
  return (
    <button
      type="button"
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg whitespace-nowrap transition-[filter,background-color,box-shadow] duration-100 outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-panel disabled:pointer-events-none disabled:border-line-strong disabled:bg-panel disabled:text-fg-unused disabled:shadow-none ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') sfx.play('hover')
        onPointerEnter?.(event)
      }}
      onClick={(event) => {
        if (sound) sfx.play(sound)
        onClick?.(event)
      }}
      {...props}
    />
  )
}
