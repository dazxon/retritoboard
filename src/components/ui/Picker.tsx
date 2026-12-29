import { useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useAnchoredPosition } from '../../lib/useAnchoredPosition'
import { useDismiss } from '../../lib/useDismiss'
import { usePhone } from '../../lib/usePhone'
import { cx } from './cx'
import { Dialog } from './Dialog'
import { POPOVER } from './surface'

type Props = {
  // Botón que lo abre: se posiciona contra él y tocarlo no cuenta como "afuera"
  anchorRef: RefObject<HTMLElement | null>
  label: string
  width: number
  height: number
  onClose: () => void
  children: ReactNode
}

// Opciones que se abren desde un botón: flotan al lado o, en celular, suben
// desde abajo.
export function Picker(props: Props) {
  if (!usePhone()) return <Floating {...props} />
  const { label, height, onClose, children } = props
  return (
    <Dialog label={label} onClose={onClose} focusPanel className="max-w-md">
      <div
        className="px-3 pb-3 flex flex-col"
        // Entra entera arriba del teclado, con la manija
        style={{ height: `min(${height}px, 100dvh - 4rem - var(--keyboard, 0px))` }}
      >
        {children}
      </div>
    </Dialog>
  )
}

function Floating({ anchorRef, label, width, height, onClose, children }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const fitted = Math.min(width, window.innerWidth - 16)
  const pos = useAnchoredPosition(anchorRef, fitted, height)

  useDismiss([ref, anchorRef], onClose)

  if (!pos) return null

  // Que tocar o scrollear adentro no arranque el drag de la tarjeta de abajo
  // (los eventos de React suben por el portal hasta el sortable).
  return createPortal(
    <div
      ref={ref}
      className={cx(POPOVER, 'fixed z-50 p-3 flex flex-col')}
      style={{ ...pos, width: fitted, height }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') onClose()
      }}
      role="dialog"
      aria-label={label}
    >
      {children}
    </div>,
    document.body,
  )
}
