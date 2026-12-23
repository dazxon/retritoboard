import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cx } from './cx'

type Props = {
  // Escape, el gesto de volver de Android o click en el fondo
  onClose: () => void
  // id del título (y de la descripción) para el lector de pantalla
  labelledBy: string
  describedBy?: string
  role?: 'dialog' | 'alertdialog'
  // Ancho máximo y layout del panel
  className?: string
  children: ReactNode
}

// Base de los modales: <dialog> nativo con showModal(). El navegador se ocupa
// de lo que a mano sale mal: el foco no se escapa, lo de atrás queda inerte,
// al cerrar el foco vuelve al botón que lo abrió, y va por encima de todo sin
// pelear z-index ni transforms. Se monta para abrir y se desmonta para cerrar.
// El foco inicial va al elemento con data-autofocus (si no, al primero).
export function Dialog({
  onClose,
  labelledBy,
  describedBy,
  role,
  className,
  children,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.showModal()
    el.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    // Cerrar antes de que React lo saque del DOM: es lo que devuelve el foco
    return () => el.close()
  }, [])

  return createPortal(
    <dialog
      ref={ref}
      role={role}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // El contenido cubre todo el panel: si el target es el <dialog>, fue el fondo
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      // Que las teclas no lleguen a los atajos de la sala (flechas al presentar)
      onKeyDown={(e) => e.stopPropagation()}
      className={cx(
        'modal m-auto w-[calc(100%-2rem)] overflow-hidden bg-surface text-ink border border-line rounded-2xl shadow-pop animate-pop-in focus:outline-none',
        className,
      )}
    >
      {children}
    </dialog>,
    document.body,
  )
}
