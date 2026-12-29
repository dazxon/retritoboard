import { useSyncExternalStore } from 'react'

// Celular, parado o acostado. En sync con @custom-variant phone (index.css).
const query = window.matchMedia('(max-width: 639px), ((pointer: coarse) and (max-height: 480px))')

const subscribe = (onChange: () => void) => {
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export const usePhone = () => useSyncExternalStore(subscribe, () => query.matches)
