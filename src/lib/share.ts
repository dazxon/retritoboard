// Compartir con el menú del teléfono (WhatsApp, Slack, AirDrop…).

type Shared = 'shared' | 'cancelled' | 'failed'

export const canShareLink = () => typeof navigator !== 'undefined' && !!navigator.share

export function canShareImage(): boolean {
  if (!canShareLink() || !navigator.canShare) return false
  return navigator.canShare({ files: [new File([], 'imagen.png', { type: 'image/png' })] })
}

// Hay que llamarla dentro del toque, sin esperar nada antes: si no, Safari no
// abre el menú. Cerrar el menú sin elegir no es un error.
export async function share(data: ShareData): Promise<Shared> {
  try {
    await navigator.share(data)
    return 'shared'
  } catch (e) {
    return e instanceof Error && e.name === 'AbortError' ? 'cancelled' : 'failed'
  }
}
