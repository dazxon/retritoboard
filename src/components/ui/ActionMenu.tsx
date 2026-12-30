import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Ellipsis } from 'lucide-react'
import { cx } from './cx'
import { IconButton } from './IconButton'
import { Picker } from './Picker'

type Action = {
  label: string
  // Ícono de lucide
  icon: ReactNode
  onSelect: () => void
  danger?: boolean
}

type Props = {
  label: string
  actions: Action[]
  className?: string
  onPointerDown?: (e: PointerEvent) => void
}

const ROW = 52

// Con el dedo, las acciones de algo van detrás de un solo botón de 44 px y se
// eligen por su nombre: así no se borra nada por tocar al lado.
export function ActionMenu({ label, actions, className, onPointerDown }: Props) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <IconButton
        ref={ref}
        label={label}
        size="touch"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onPointerDown={onPointerDown}
        className={className}
      >
        <Ellipsis />
      </IconButton>
      {open && (
        <Picker
          anchorRef={ref}
          label={label}
          width={240}
          height={actions.length * ROW + 26}
          onClose={() => setOpen(false)}
        >
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => {
                setOpen(false)
                a.onSelect()
              }}
              className={cx(
                'h-13 shrink-0 px-3 flex items-center gap-3 rounded-control text-left text-body font-medium transition hover:bg-surface-muted active:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 [&_svg]:size-5',
                a.danger ? 'text-red-600 dark:text-red-400' : 'text-ink',
              )}
            >
              {a.icon}
              {a.label}
            </button>
          ))}
        </Picker>
      )}
    </>
  )
}
