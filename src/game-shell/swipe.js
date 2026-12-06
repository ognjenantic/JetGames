/*
 * Swipe kontrole za igre na telefonu (i prevlačenje mišem): pokret prstom duži od praga
 * javlja pravac ('up' | 'down' | 'left' | 'right') po dominantnoj osi. Posle svakog
 * javljenog pravca početna tačka se pomera na trenutnu, pa jedan neprekinut pokret
 * može da skrene više puta (npr. gore pa desno).
 *
 * Element treba da ima `touch-none` (touch-action: none), da browser ne skroluje stranu.
 */

export const SWIPE_THRESHOLD = 22 // px
const FLICK_THRESHOLD = 10 // px: kratak potez koji se završi pre praga ipak je swipe (pri podizanju prsta)

/** Da li je uređaj pre svega na dodir (telefon, tablet). */
export const isTouchDevice = () => window.matchMedia?.('(pointer: coarse)').matches ?? false

/** Kači swipe na element; vraća funkciju za skidanje. */
export function attachSwipe(element, onDirection, { threshold = SWIPE_THRESHOLD } = {}) {
  let start = null
  const direction = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')

  const onDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    start = { x: event.clientX, y: event.clientY, id: event.pointerId, fired: false }
    // Prst ostaje "uhvaćen" i kad izađe van elementa, pa pokret ne puca na ivici table.
    element.setPointerCapture?.(event.pointerId)
  }
  const onMove = (event) => {
    if (!start || event.pointerId !== start.id) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return
    onDirection(direction(dx, dy))
    start = { ...start, x: event.clientX, y: event.clientY, fired: true }
  }
  const onUp = (event) => {
    if (!start || event.pointerId !== start.id) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!start.fired && event.type === 'pointerup' && Math.max(Math.abs(dx), Math.abs(dy)) >= FLICK_THRESHOLD) {
      onDirection(direction(dx, dy))
    }
    start = null
  }

  element.addEventListener('pointerdown', onDown)
  element.addEventListener('pointermove', onMove)
  element.addEventListener('pointerup', onUp)
  element.addEventListener('pointercancel', onUp)
  return () => {
    element.removeEventListener('pointerdown', onDown)
    element.removeEventListener('pointermove', onMove)
    element.removeEventListener('pointerup', onUp)
    element.removeEventListener('pointercancel', onUp)
  }
}
