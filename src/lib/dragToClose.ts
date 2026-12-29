const START = 8
const FLICK = 0.5 // px por ms

// ¿Hay algo desplazado entre lo que se tocó y el panel? Entonces bajar el dedo
// es scroll, no cerrar.
function isScrolled(from: Element, panel: HTMLElement) {
  for (let el: Element | null = from; el; el = el.parentElement) {
    if (el.scrollTop > 0) return true
    if (el === panel) return false
  }
  return false
}

// Bajar el panel con el dedo lo cierra; si se suelta antes, vuelve a su lugar.
// Con listeners nativos: React registra touchmove como pasivo.
export function dragToClose(panel: HTMLElement, onClose: () => void) {
  let start: { x: number; y: number; at: number } | null = null
  let dy = 0
  let dragging = false

  const settle = (transform: string) => {
    panel.style.transition = 'transform 0.18s ease-out'
    panel.style.transform = transform
  }

  function onStart(e: TouchEvent) {
    const target = e.target as Element
    start = null
    if (e.touches.length > 1) {
      if (dragging) settle('')
      dragging = false
      return
    }
    if (target === panel || target.closest('input, textarea') || isScrolled(target, panel)) return
    start = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp }
    dy = 0
  }

  function onMove(e: TouchEvent) {
    if (!start) return
    const dx = e.touches[0].clientX - start.x
    dy = e.touches[0].clientY - start.y
    if (!dragging) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < START) return
      if (dy < Math.abs(dx)) {
        start = null
        return
      }
      dragging = true
      panel.style.animation = 'none'
      panel.style.transition = 'none'
    }
    if (e.cancelable) e.preventDefault()
    panel.style.transform = `translateY(${Math.max(0, dy)}px)`
  }

  function onEnd(e: TouchEvent) {
    if (!dragging || !start) return
    const speed = dy / Math.max(1, e.timeStamp - start.at)
    const close =
      e.type === 'touchend' && (dy > Math.min(120, panel.offsetHeight / 3) || speed > FLICK)
    settle(close ? 'translateY(100%)' : '')
    dragging = false
    start = null
    if (close) setTimeout(onClose, 160)
  }

  panel.addEventListener('touchstart', onStart, { passive: true })
  panel.addEventListener('touchmove', onMove, { passive: false })
  panel.addEventListener('touchend', onEnd)
  panel.addEventListener('touchcancel', onEnd)
  return () => {
    panel.removeEventListener('touchstart', onStart)
    panel.removeEventListener('touchmove', onMove)
    panel.removeEventListener('touchend', onEnd)
    panel.removeEventListener('touchcancel', onEnd)
  }
}
