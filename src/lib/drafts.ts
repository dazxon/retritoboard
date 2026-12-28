import { nanoid } from 'nanoid'

// Lo que se está escribiendo en cada columna, guardado en el navegador para que
// siga ahí al recargar. `pending` son tarjetas ya agregadas que Firestore
// todavía no confirmó: viven en memoria, así que al recargar sin señal se
// perderían. Si la página se recarga antes de la confirmación, su texto vuelve
// al cuadro de escritura.
type Stored = { text: string; pending: { id: string; text: string }[] }

const keyOf = (roomId: string, columnId: string) =>
  `retritoboard:draft:${roomId}:${columnId}`

// Las agregadas desde que se cargó la página: Firestore las sigue mandando
// aunque se salga de la sala, no hay que devolverlas
const sentHere = new Set<string>()

function read(key: string): Stored {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Stored> | null
    return {
      text: typeof raw?.text === 'string' ? raw.text : '',
      pending: Array.isArray(raw?.pending)
        ? raw.pending.filter((p) => typeof p?.id === 'string' && typeof p.text === 'string')
        : [],
    }
  } catch {
    return { text: '', pending: [] }
  }
}

function write(key: string, value: Stored) {
  try {
    if (!value.text && value.pending.length === 0) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // localStorage lleno o bloqueado: ignorar
  }
}

// Con qué arranca el cuadro de escritura. Llamarla dos veces da lo mismo.
export function restoreDraft(roomId: string, columnId: string): string {
  const key = keyOf(roomId, columnId)
  const { text, pending } = read(key)
  const lost = pending.filter((p) => !sentHere.has(p.id))
  if (lost.length === 0) return text
  const restored = [...lost.map((p) => p.text), text].filter(Boolean).join('\n')
  write(key, { text: restored, pending: pending.filter((p) => sentHere.has(p.id)) })
  return restored
}

export function saveDraft(roomId: string, columnId: string, text: string) {
  const key = keyOf(roomId, columnId)
  write(key, { ...read(key), text: text.trim() ? text : '' })
}

// Al agregar una tarjeta. Devuelve la función que avisa que ya no está pendiente.
export function trackPending(roomId: string, columnId: string, text: string): () => void {
  if (!text) return () => {}
  const key = keyOf(roomId, columnId)
  const id = nanoid(6)
  sentHere.add(id)
  const stored = read(key)
  write(key, { ...stored, pending: [...stored.pending, { id, text }] })
  return () => {
    const now = read(key)
    write(key, { ...now, pending: now.pending.filter((p) => p.id !== id) })
  }
}
