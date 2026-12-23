import { useId, type ReactNode } from 'react'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { cx } from './cx'

type Props = {
  // danger: se pierde algo y no hay vuelta atrás
  tone?: 'danger' | 'primary'
  // Ícono de lucide
  icon: ReactNode
  // La pregunta, con el nombre de lo que se toca
  title: string
  // Qué pasa si seguís
  children: ReactNode
  // El verbo de la acción ("Eliminar columna"), nunca "Aceptar"
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}

// Confirmación antes de algo que no se puede deshacer. Si se puede revertir,
// mejor hacerlo directo y ofrecer "Deshacer" (showToast en lib/toast.ts).
export function ConfirmDialog({
  tone = 'primary',
  icon,
  title,
  children,
  confirmLabel,
  onConfirm,
  onCancel,
}: Props) {
  const id = useId()
  const danger = tone === 'danger'
  return (
    <Dialog
      role="alertdialog"
      labelledBy={`${id}-title`}
      describedBy={`${id}-body`}
      onClose={onCancel}
      className="max-w-md"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <span
            className={cx(
              'size-11 shrink-0 rounded-full inline-flex items-center justify-center [&_svg]:size-5',
              danger
                ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                : 'bg-primary-100 text-primary-700 dark:bg-primary-900/50 dark:text-primary-200',
            )}
            aria-hidden
          >
            {icon}
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id={`${id}-title`}
              className="font-display text-lg leading-snug font-bold text-ink break-words line-clamp-4"
            >
              {title}
            </h2>
            <div
              id={`${id}-body`}
              className="mt-1.5 text-sm leading-relaxed text-ink-muted flex flex-col gap-1.5"
            >
              {children}
            </div>
          </div>
        </div>
        {/* En lo irreversible el foco arranca en Cancelar: un Enter de más no borra nada */}
        <div className="mt-6 flex justify-end gap-2 max-sm:*:flex-1">
          <Button onClick={onCancel} data-autofocus={danger || undefined}>
            Cancelar
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            onClick={onConfirm}
            data-autofocus={!danger || undefined}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
