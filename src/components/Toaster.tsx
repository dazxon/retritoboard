import { useEffect, useState, useSyncExternalStore } from 'react'
import { TriangleAlert, Undo2, X } from 'lucide-react'
import { dismissToast, getToasts, subscribeToasts, type Toast } from '../lib/toast'
import { cx } from './ui/cx'

const DURATION_MS = 7000

// Avisos abajo al centro (en celular, arriba de la barra de controles)
export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts)
  return (
    <div
      role="status"
      className="fixed z-50 bottom-[calc(1rem+max(var(--dock,0px),env(safe-area-inset-bottom)))] left-page right-page sm:left-1/2 sm:right-auto sm:w-96 sm:-translate-x-1/2 flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((t) => (
        <ToastItem key={t.key} toast={t} />
      ))}
    </div>
  )
}

function ToastItem({ toast }: { toast: Toast }) {
  const { id, message, detail, tone, action, sticky } = toast
  // Con el mouse o el foco encima no se va
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held || sticky) return
    const t = setTimeout(() => dismissToast(id), DURATION_MS)
    return () => clearTimeout(t)
  }, [held, id, sticky])

  const button =
    'shrink-0 inline-flex items-center justify-center rounded-control h-9 pointer-coarse:h-10 transition hover:bg-surface/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400'

  return (
    // Colores invertidos (tinta de fondo): se distingue de las tarjetas
    <div
      className="pointer-events-auto flex items-center gap-1 min-h-12 py-1.5 pl-4 pr-1.5 rounded-card bg-ink text-surface shadow-pop animate-pop-in"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {tone === 'error' && (
        <TriangleAlert
          className="size-4 mr-1.5 shrink-0 text-red-400 dark:text-red-600"
          aria-hidden
        />
      )}
      <div className="min-w-0 flex-1 text-sm">
        <p className={cx('font-medium [overflow-wrap:anywhere] select-text', detail && !sticky && 'truncate')}>{message}</p>
        {detail && (
          <p
            className={cx(
              'text-meta opacity-70',
              // Con el celular acostado sobra poco alto y este no se va solo
              sticky ? '[@media(max-height:480px)]:hidden' : 'truncate',
            )}
          >
            {detail}
          </p>
        )}
      </div>
      {action && (
        <button
          type="button"
          onClick={() => {
            dismissToast(id)
            action.onClick()
          }}
          className={cx(
            button,
            'px-3 gap-1.5 text-sm font-semibold text-primary-300 dark:text-primary-700',
          )}
        >
          <Undo2 className="size-4" aria-hidden />
          {action.label}
        </button>
      )}
      <button
        type="button"
        aria-label="Cerrar aviso"
        onClick={() => dismissToast(id)}
        className={cx(button, 'w-9 opacity-70 hover:opacity-100')}
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  )
}
