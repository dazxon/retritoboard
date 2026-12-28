// Avisos cortos abajo de la pantalla, casi siempre con "Deshacer". Store chico
// fuera de React: se llama a showToast desde cualquier handler y los dibuja
// <Toaster /> (montado una vez en main.tsx).

export type ToastInput = {
  // Con el mismo id, el nuevo reemplaza al anterior
  id: string
  message: string
  // Segunda línea, recortada (p. ej. el texto de la tarjeta)
  detail?: string
  tone?: 'neutral' | 'error'
  action?: { label: string; onClick: () => void }
  // No se va solo: queda hasta cerrarlo o llamar a dismissToast (p. ej. mientras
  // no hay conexión)
  sticky?: boolean
}
// key cambia en cada aviso, aunque repita id: así arranca de nuevo su tiempo
export type Toast = ToastInput & { key: number }

// Con más, se va el más viejo (los sticky no cuentan)
export const MAX_TOASTS = 3

export function addToast(list: Toast[], toast: Toast): Toast[] {
  const next = [...list.filter((t) => t.id !== toast.id), toast]
  const extra = next.filter((t) => !t.sticky).slice(0, -MAX_TOASTS)
  return next.filter((t) => !extra.includes(t))
}

let toasts: Toast[] = []
let nextKey = 1
const listeners = new Set<() => void>()

function set(next: Toast[]) {
  toasts = next
  listeners.forEach((l) => l())
}

export function showToast(toast: ToastInput) {
  set(addToast(toasts, { ...toast, key: nextKey++ }))
}

export function dismissToast(id: string) {
  if (toasts.some((t) => t.id === id)) set(toasts.filter((t) => t.id !== id))
}

export function subscribeToasts(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getToasts() {
  return toasts
}
