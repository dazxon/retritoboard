import { beforeEach, describe, expect, it, vi } from 'vitest'

// Se falsea sólo el borde (Firestore): se mira qué se escribe y dónde.
const calls = vi.hoisted(() => ({
  add: [] as unknown[][],
  update: [] as unknown[][],
  del: [] as unknown[][],
}))

vi.mock('./firebase', () => ({ db: 'DB' }))
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...path: string[]) => ({ kind: 'collection', path: path.join('/') }),
  doc: (_db: unknown, ...path: string[]) => ({ kind: 'doc', path: path.join('/') }),
  addDoc: async (...a: unknown[]) => void calls.add.push(a),
  updateDoc: async (...a: unknown[]) => void calls.update.push(a),
  deleteDoc: async (...a: unknown[]) => void calls.del.push(a),
  serverTimestamp: () => 'SERVER_TS',
  deleteField: () => 'DELETE_FIELD',
  arrayRemove: (v: unknown) => ({ arrayRemove: v }),
  FieldPath: class {
    segments: string[]
    constructor(...s: string[]) {
      this.segments = s
    }
  },
}))

import { createCard, deleteCard, moveCard, restoreCard, toggleReaction, updateCard } from './cards'

beforeEach(() => {
  calls.add.length = 0
  calls.update.length = 0
  calls.del.length = 0
})

const base = { roomId: 'r1', columnId: 'c1', authorUid: 'u1', authorName: 'Ana', order: 3 }

describe('createCard', () => {
  it('guarda la tarjeta en la sala con el texto recortado y sin campos de media vacíos', async () => {
    await createCard({ ...base, content: '  hola  ' })
    expect(calls.add).toHaveLength(1)
    const [target, data] = calls.add[0] as [{ path: string }, Record<string, unknown>]
    expect(target.path).toBe('rooms/r1/cards')
    expect(data).toEqual({
      columnId: 'c1',
      authorUid: 'u1',
      authorName: 'Ana',
      content: 'hola',
      order: 3,
      createdAt: 'SERVER_TS',
    })
    expect(data).not.toHaveProperty('mediaUrl')
    expect(data).not.toHaveProperty('copiedFrom')
  })

  it('conserva gif y origen cuando vienen', async () => {
    await createCard({ ...base, content: 'x', mediaUrl: 'https://g/1.webp', mediaType: 'gif', copiedFrom: 'card9' })
    const data = calls.add[0][1] as Record<string, unknown>
    expect(data).toMatchObject({ mediaUrl: 'https://g/1.webp', mediaType: 'gif', copiedFrom: 'card9' })
  })
})

describe('updateCard', () => {
  it('no escribe nada si no hay nada que cambiar', async () => {
    await updateCard({ roomId: 'r1', cardId: 'k1' })
    expect(calls.update).toHaveLength(0)
  })

  it('recorta el texto y no toca el gif si mediaUrl no viene', async () => {
    await updateCard({ roomId: 'r1', cardId: 'k1', content: ' nuevo ' })
    const [target, data] = calls.update[0] as [{ path: string }, Record<string, unknown>]
    expect(target.path).toBe('rooms/r1/cards/k1')
    expect(data).toEqual({ content: 'nuevo' })
  })

  it('mediaUrl null quita el gif y su tipo', async () => {
    await updateCard({ roomId: 'r1', cardId: 'k1', mediaUrl: null })
    expect(calls.update[0][1]).toEqual({ mediaUrl: 'DELETE_FIELD', mediaType: 'DELETE_FIELD' })
  })

  it('mediaUrl string pone el gif con su tipo', async () => {
    await updateCard({ roomId: 'r1', cardId: 'k1', mediaUrl: 'https://g/2.webp' })
    expect(calls.update[0][1]).toEqual({ mediaUrl: 'https://g/2.webp', mediaType: 'gif' })
  })
})

describe('moveCard', () => {
  it('cambia columna y orden de la tarjeta indicada', async () => {
    await moveCard({ roomId: 'r1', cardId: 'k1', columnId: 'c2', order: 5 })
    const [target, data] = calls.update[0] as [{ path: string }, unknown]
    expect(target.path).toBe('rooms/r1/cards/k1')
    expect(data).toEqual({ columnId: 'c2', order: 5 })
  })
})

describe('borrar y restaurar', () => {
  it('borrar es soft-delete: marca quién y cuándo, y nunca elimina el documento', async () => {
    await deleteCard({ roomId: 'r1', cardId: 'k1', deletedBy: 'u1', deletedByName: 'Ana' })
    expect(calls.del).toHaveLength(0)
    expect(calls.update[0][1]).toEqual({
      deleted: true,
      deletedBy: 'u1',
      deletedByName: 'Ana',
      deletedAt: 'SERVER_TS',
    })
  })

  it('restaurar limpia los cuatro campos del borrado', async () => {
    await restoreCard({ roomId: 'r1', cardId: 'k1' })
    expect(calls.del).toHaveLength(0)
    expect(calls.update[0][1]).toEqual({
      deleted: 'DELETE_FIELD',
      deletedBy: 'DELETE_FIELD',
      deletedByName: 'DELETE_FIELD',
      deletedAt: 'DELETE_FIELD',
    })
  })
})

describe('toggleReaction', () => {
  const segs = (p: unknown) => (p as { segments: string[] }).segments

  it('poner escribe sólo reactionsBy.{uid}.{emoji} con la hora', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1234)
    await toggleReaction({ roomId: 'r1', cardId: 'k1', uid: 'u1', toggle: { add: true, emojiKey: '👍' } })
    vi.restoreAllMocks()
    const args = calls.update[0]
    expect(args).toHaveLength(3)
    expect(segs(args[1])).toEqual(['reactionsBy', 'u1', '👍'])
    expect(args[2]).toBe(1234)
  })

  it('sacar borra la clave', async () => {
    await toggleReaction({ roomId: 'r1', cardId: 'k1', uid: 'u1', toggle: { add: false, emojiKey: '👍' } })
    expect(calls.update[0][2]).toBe('DELETE_FIELD')
  })

  it('si había reacción vieja, además saca el uid de ese set', async () => {
    await toggleReaction({
      roomId: 'r1',
      cardId: 'k1',
      uid: 'u1',
      toggle: { add: false, emojiKey: '👍', legacyKey: 'thumbsup' } as never,
    })
    const args = calls.update[0]
    expect(segs(args[3])).toEqual(['reactions', 'thumbsup'])
    expect(args[4]).toEqual({ arrayRemove: 'u1' })
  })
})
