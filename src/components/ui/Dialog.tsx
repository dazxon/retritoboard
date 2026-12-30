import { useEffect, useLayoutEffect, useRef, type ReactNode, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import { closeWithBack } from '../../lib/closeWithBack'
import { dragToClose } from '../../lib/dragToClose'
import { usePhone } from '../../lib/usePhone'
import { cx } from './cx'

type Props = {
  // Escape, "atrás", click en el fondo o bajarlo con el dedo (celular)
  onClose: () => void
  // id del título (y de la descripción) para el lector de pantalla
  labelledBy?: string
  label?: string
  describedBy?: string
  role?: 'dialog' | 'alertdialog'
  // El foco inicial queda en el panel: que no se abra el teclado solo
  focusPanel?: boolean
  // Ancho máximo y layout del panel
  className?: string
  children: ReactNode
}

// Base de los modales: <dialog> nativo con showModal(). El navegador se ocupa
// de lo que a mano sale mal: el foco no se escapa, lo de atrás queda inerte,
// al cerrar el foco vuelve al botón que lo abrió, y va por encima de todo sin
// pelear z-index ni transforms. Se monta para abrir y se desmonta para cerrar.
// El foco inicial va al elemento con data-autofocus (si no, al primero).
// En celular es una hoja pegada abajo que se cierra bajándola con el dedo.

// Que tocar adentro no arranque el arrastre de la tarjeta desde la que se abrió
// (los eventos de React suben por el portal)
const stop = (e: SyntheticEvent) => e.stopPropagation()

export function Dialog({
  onClose,
  labelledBy,
  label,
  describedBy,
  role,
  focusPanel,
  className,
  children,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const phone = usePhone()
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => closeWithBack(close), [])
  useEffect(() => {
    if (phone && ref.current) return dragToClose(ref.current, () => close.current())
  }, [phone])

  // iPhone no achica la página con el teclado: la hoja sube lo que tapa
  useEffect(() => {
    const vv = window.visualViewport
    if (!phone || !vv) return
    const update = () => {
      const covered = vv.scale === 1 ? window.innerHeight - vv.height - vv.offsetTop : 0
      ref.current?.style.setProperty('--keyboard', `${Math.max(0, covered)}px`)
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [phone])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.toggleAttribute('autofocus', !!focusPanel)
    el.showModal()
    if (focusPanel) el.focus()
    else el.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    // Cerrar antes de que React lo saque del DOM: es lo que devuelve el foco
    return () => el.close()
  }, [focusPanel])

  return createPortal(
    <dialog
      ref={ref}
      tabIndex={-1}
      role={role}
      aria-labelledby={labelledBy}
      aria-label={label}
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
      onKeyDown={stop}
      onPointerDown={stop}
      onMouseDown={stop}
      onTouchStart={stop}
      className={cx(
        'modal m-auto w-[calc(100%-2*var(--page-gutter))] overflow-hidden bg-surface text-ink border border-line rounded-2xl shadow-pop animate-pop-in focus:outline-none',
        'phone:mb-(--keyboard,0px) phone:rounded-b-none phone:border-b-0 phone:overflow-y-auto phone:overscroll-contain max-sm:w-full max-sm:max-w-none phone:max-h-[calc(100dvh-1.5rem-var(--keyboard,0px))] phone:pb-[env(safe-area-inset-bottom)]',
        className,
      )}
    >
      {phone && (
        <div className="py-2 flex justify-center shrink-0" aria-hidden>
          <span className="h-1 w-10 rounded-full bg-line-strong" />
        </div>
      )}
      {children}
    </dialog>,
    document.body,
  )
}
