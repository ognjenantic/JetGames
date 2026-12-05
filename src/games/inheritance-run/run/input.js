/*
 * Unos: promena trake (←/→, A/D, swipe, tap) i akcija (Space, ↑, W; boost u letu).
 * Swipe se okida čim prst pređe prag, ne tek kad se podigne, da odziv bude odmah.
 * Tap bez pomeranja skreće ka strani table na koju je kliknuto, osim kad
 * tapIsAction() kaže da tap trenutno znači akciju (vozilo je u vazduhu).
 *
 * steer(dir) dobija -1 (levo) ili 1 (desno). Vraća funkciju za gašenje.
 */
const LEFT = new Set(['ArrowLeft', 'KeyA'])
const RIGHT = new Set(['ArrowRight', 'KeyD'])
const ACTION = new Set(['Space', 'ArrowUp', 'KeyW'])
const SWIPE_PX = 28

export function attachInput(element, { steer, action = () => {}, tapIsAction = () => false }) {
  let touch = null // { id, x, y, fired }

  function onKeyDown(event) {
    if (ACTION.has(event.code)) {
      event.preventDefault()
      if (!event.repeat) action()
      return
    }
    const dir = LEFT.has(event.code) ? -1 : RIGHT.has(event.code) ? 1 : 0
    if (dir === 0) return
    event.preventDefault()
    if (!event.repeat) steer(dir)
  }

  function onPointerDown(event) {
    if (event.button !== 0) return
    if (tapIsAction()) {
      action()
      touch = null
      return
    }
    touch = { id: event.pointerId, x: event.clientX, y: event.clientY, fired: false }
    element.setPointerCapture?.(event.pointerId)
  }

  function onPointerMove(event) {
    if (!touch || touch.id !== event.pointerId || touch.fired) return
    const dx = event.clientX - touch.x
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(event.clientY - touch.y)) {
      touch.fired = true
      steer(Math.sign(dx))
    }
  }

  function onPointerUp(event) {
    if (!touch || touch.id !== event.pointerId) return
    if (!touch.fired) {
      const rect = element.getBoundingClientRect()
      steer(event.clientX < rect.left + rect.width / 2 ? -1 : 1)
    }
    touch = null
  }

  function onPointerCancel() {
    touch = null
  }

  window.addEventListener('keydown', onKeyDown)
  element.addEventListener('pointerdown', onPointerDown)
  element.addEventListener('pointermove', onPointerMove)
  element.addEventListener('pointerup', onPointerUp)
  element.addEventListener('pointercancel', onPointerCancel)
  return () => {
    window.removeEventListener('keydown', onKeyDown)
    element.removeEventListener('pointerdown', onPointerDown)
    element.removeEventListener('pointermove', onPointerMove)
    element.removeEventListener('pointerup', onPointerUp)
    element.removeEventListener('pointercancel', onPointerCancel)
  }
}
