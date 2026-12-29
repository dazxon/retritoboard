// "Atrás" cierra el diálogo de arriba en vez de salir de la sala. Cada diálogo
// abierto suma una entrada al historial, con la misma URL y su profundidad en
// `sheet`; el resto del state es del router y se conserva.
type Close = { current: () => void }

const open: Close[] = []
let going = false
let scheduled = false

const depth = (): number => window.history.state?.sheet ?? 0

// Deja el historial con tantas entradas como diálogos abiertos. Va diferido:
// un diálogo que reemplaza a otro (o StrictMode) no mueve el historial.
function schedule() {
  if (scheduled) return
  scheduled = true
  setTimeout(() => {
    scheduled = false
    if (going) return
    while (depth() < open.length) {
      window.history.pushState({ ...window.history.state, sheet: depth() + 1 }, '')
    }
    if (depth() > open.length) {
      going = true
      window.history.go(open.length - depth())
    }
  })
}

window.addEventListener('popstate', () => {
  // Si volvimos nosotros, lo que se abrió mientras tanto no se cierra
  if (!going) open.slice(depth()).reverse().forEach((close) => close.current())
  going = false
  schedule()
})
// Recargar con un diálogo abierto deja su entrada sin dueño
schedule()

export function closeWithBack(close: Close) {
  open.push(close)
  schedule()
  return () => {
    open.splice(open.indexOf(close), 1)
    schedule()
  }
}
