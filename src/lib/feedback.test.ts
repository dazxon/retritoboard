import { beforeEach, describe, expect, it, vi } from 'vitest'

const added = vi.hoisted(() => [] as unknown[][])

vi.mock('./firebase', () => ({ db: 'DB' }))
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, name: string) => ({ path: name }),
  addDoc: async (...a: unknown[]) => void added.push(a),
  serverTimestamp: () => 'SERVER_TS',
}))

import { sendFeedback } from './feedback'

beforeEach(() => {
  added.length = 0
})

describe('sendFeedback', () => {
  it('rechaza un mensaje vacío o de puro espacio sin escribir nada', async () => {
    await expect(sendFeedback({ uid: 'u1', message: '   \n ' })).rejects.toThrow('vacío')
    expect(added).toHaveLength(0)
  })

  it('acepta justo 2000 caracteres y rechaza 2001 (el límite de firestore.rules)', async () => {
    await sendFeedback({ uid: 'u1', message: 'a'.repeat(2000) })
    expect(added).toHaveLength(1)
    await expect(sendFeedback({ uid: 'u1', message: 'a'.repeat(2001) })).rejects.toThrow('2000')
    expect(added).toHaveLength(1)
  })

  it('el largo se mide después de recortar', async () => {
    await sendFeedback({ uid: 'u1', message: `  ${'a'.repeat(2000)}  ` })
    expect(added).toHaveLength(1)
  })

  it('guarda en feedback con el uid, el mensaje recortado y la ruta (vacía si no hay)', async () => {
    await sendFeedback({ uid: 'u1', message: ' me gustó ' })
    const [target, data] = added[0] as [{ path: string }, Record<string, unknown>]
    expect(target.path).toBe('feedback')
    expect(data).toMatchObject({ uid: 'u1', message: 'me gustó', route: '', createdAt: 'SERVER_TS' })
  })

  it('manda la ruta cuando viene y corta el userAgent a 300', async () => {
    vi.stubGlobal('navigator', { userAgent: 'x'.repeat(500) })
    try {
      await sendFeedback({ uid: 'u1', message: 'hola', route: '/room/abc' })
    } finally {
      vi.unstubAllGlobals()
    }
    const data = added[0][1] as { route: string; userAgent: string }
    expect(data.route).toBe('/room/abc')
    expect(data.userAgent).toHaveLength(300)
  })
})
