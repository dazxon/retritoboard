import { useSyncExternalStore } from 'react'

function mediaHook(media: string) {
  const query = window.matchMedia(media)
  const subscribe = (onChange: () => void) => {
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }
  return () => useSyncExternalStore(subscribe, () => query.matches)
}

// Celular, parado o acostado. En sync con @custom-variant phone (index.css).
export const usePhone = mediaHook(
  '(max-width: 639px), ((pointer: coarse) and (max-height: 480px))',
)

// Se maneja con el dedo: celular o iPad, sin mouse ni trackpad
export const useTouch = mediaHook('(pointer: coarse)')

// Celular parado: los controles de la sala van abajo. Acostado van en el
// encabezado, porque lo que falta es alto.
export const usePhoneUpright = mediaHook('(max-width: 639px)')
