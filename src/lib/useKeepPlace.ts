import { useLayoutEffect, type RefObject } from 'react'

type Place = { page: number; left: number; top: number }

// Dónde quedó cada sala, hasta recargar
const places = new Map<string, Place>()

// Salir de la sala y volver la deja donde estaba. El navegador no puede: cuando
// intenta, las tarjetas todavía no llegaron y la página es corta. En celular se
// scrollea la página y el tablero de costado; en compu, el tablero.
export function useKeepPlace(
  roomId: string,
  scrollerRef: RefObject<HTMLElement | null>,
  // Ya están las tarjetas
  ready: boolean,
) {
  useLayoutEffect(() => {
    const scroller = scrollerRef.current
    if (!ready || !scroller) return
    const place = places.get(roomId)
    if (place) {
      window.scrollTo(0, place.page)
      scroller.scrollTo(place.left, place.top)
    }
    return () => {
      places.set(roomId, {
        page: window.scrollY,
        left: scroller.scrollLeft,
        top: scroller.scrollTop,
      })
    }
  }, [roomId, scrollerRef, ready])
}
