import { useEffect, useLayoutEffect, type RefObject } from 'react'

// Deja en --dock el alto de la barra fija de abajo (celular parado), para que
// los avisos y el pie de la página no queden tapados. Sin barra no existe.
export function useDockHeight(ref: RefObject<HTMLElement | null>, shown: boolean) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!shown || !el) return
    const root = document.documentElement
    const update = () => root.style.setProperty('--dock', `${el.offsetHeight}px`)
    // Ya, sin esperar al observer: useKeepPlace necesita la página con su alto
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, shown])

  // Se saca después de que useKeepPlace anotó el lugar: sacarla achica la página
  useEffect(() => {
    if (!shown) return
    return () => {
      document.documentElement.style.removeProperty('--dock')
    }
  }, [shown])
}
