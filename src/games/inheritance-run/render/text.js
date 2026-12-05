import { CODE_COLORS, tokenize } from './syntax.js'

/*
 * Tekst na stazi koji se glatko skalira. Font se uvek postavlja u istoj veličini (BASE),
 * a na ekranu se uvećava transformacijom konteksta. Tako tekst raste kontinualno dok mu
 * se vozilo približava, bez skokova u celim pikselima (font od 13px pa 14px...) i bez
 * podrhtavanja kada se dugačak tekst smanjuje da stane.
 */

export const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace'
const BASE = 64
const MIN_SIZE = 2.5 // ispod ovoga (px) se tekst ne crta

const widths = new Map()

/** Širina teksta u veličini BASE (keš: isti tekstovi se mere svaki frejm). */
function measure(ctx, text, weight) {
  const key = `${weight}|${text}`
  let width = widths.get(key)
  if (width === undefined) {
    ctx.font = `${weight} ${BASE}px ${MONO}`
    width = ctx.measureText(text).width
    if (widths.size > 500) widths.clear()
    widths.set(key, width)
  }
  return width
}

/** Veličina (px) u kojoj tekst staje u `maxWidth`, najviše `size`. */
export function fitSize(ctx, text, size, maxWidth, weight = 600) {
  const width = measure(ctx, text, weight)
  return maxWidth ? Math.min(size, (maxWidth / width) * BASE) : size
}

/**
 * Crta tekst veličine `size` px (ili manje, da stane u `maxWidth`) na (x, y).
 * `color` je boja ili funkcija koja dobija token (za bojenje koda). Vraća stvarnu veličinu.
 */
export function drawText(ctx, text, x, y, size, { weight = 600, align = 'center', baseline = 'middle', color = '#fff', maxWidth, code = false } = {}) {
  const fit = fitSize(ctx, text, size, maxWidth, weight)
  if (fit < MIN_SIZE || !text) return fit
  const k = fit / BASE
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(k, k)
  ctx.font = `${weight} ${BASE}px ${MONO}`
  ctx.textBaseline = baseline
  if (!code) {
    ctx.textAlign = align
    ctx.fillStyle = color
    ctx.fillText(text, 0, 0)
  } else {
    // Kod obojen kao C# u Rider-u: token po token, poravnanje se računa ručno.
    ctx.textAlign = 'left'
    const total = measure(ctx, text, weight)
    let cursor = align === 'center' ? -total / 2 : align === 'right' ? -total : 0
    for (const token of tokenize(text)) {
      ctx.fillStyle = CODE_COLORS[token.kind]
      ctx.fillText(token.text, cursor, 0)
      cursor += measure(ctx, token.text, weight)
    }
  }
  ctx.restore()
  return fit
}
