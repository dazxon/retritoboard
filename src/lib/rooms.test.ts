import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ set: [] as unknown[][], update: [] as unknown[][] }))

vi.mock('./firebase', () => ({ db: 'DB' }))
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  setDoc: async (...a: unknown[]) => void calls.set.push(a),
  updateDoc: async (...a: unknown[]) => void calls.update.push(a),
  serverTimestamp: () => 'SERVER_TS',
}))

import { createRoom, heartbeat, joinRoom, setRevealed, setRoomName } from './rooms'

beforeEach(() => {
  calls.set.length = 0
  calls.update.length = 0
})

type Room = {
  name: string
  createdBy: string
  revealed: boolean
  columns: Array<{ id: string; title: string; order: number; isActionables?: boolean }>
  timer: unknown
}

describe('createRoom', () => {
  it('crea la sala oculta, a nombre del creador, con cronómetro quieto de 10 minutos', async () => {
    const id = await createRoom({ name: '  Sprint 12 ', createdBy: 'admin1' })
    const [target, data] = calls.set[0] as [{ path: string }, Room]
    expect(target.path).toBe(`rooms/${id}`)
    expect(id).toHaveLength(8)
    expect(data.name).toBe('Sprint 12')
    expect(data.createdBy).toBe('admin1')
    expect(data.revealed).toBe(false)
    expect(data.timer).toEqual({ state: 'idle', endsAt: null, durationSec: 600 })
  })

  it('arranca con tres columnas ordenadas y una sola de accionables', async () => {
    await createRoom({ name: 'x', createdBy: 'a' })
    const { columns } = calls.set[0][1] as Room
    expect(columns.map((c) => c.title)).toEqual(['Lo que estuvo bien', 'Lo que mejorar', 'Accionables'])
    expect(columns.map((c) => c.order)).toEqual([0, 1, 2])
    expect(columns.filter((c) => c.isActionables).map((c) => c.title)).toEqual(['Accionables'])
    expect(new Set(columns.map((c) => c.id)).size).toBe(3)
  })

  it('sin nombre queda «Retro»', async () => {
    await createRoom({ name: '   ', createdBy: 'a' })
    expect((calls.set[0][1] as Room).name).toBe('Retro')
  })

  it('dos salas no comparten id', async () => {
    const a = await createRoom({ name: 'x', createdBy: 'a' })
    const b = await createRoom({ name: 'x', createdBy: 'a' })
    expect(a).not.toBe(b)
  })
})

describe('sala', () => {
  it('joinRoom guarda el nombre recortado en users/{uid} de esa sala', async () => {
    await joinRoom({ roomId: 'r1', uid: 'u1', name: '  Ana ' })
    const [target, data] = calls.set[0] as [{ path: string }, Record<string, unknown>]
    expect(target.path).toBe('rooms/r1/users/u1')
    expect(data).toEqual({ name: 'Ana', joinedAt: 'SERVER_TS', lastSeen: 'SERVER_TS' })
  })

  it('heartbeat sólo actualiza lastSeen (no reescribe el usuario)', async () => {
    await heartbeat('r1', 'u1')
    expect(calls.set).toHaveLength(0)
    const [target, data] = calls.update[0] as [{ path: string }, unknown]
    expect(target.path).toBe('rooms/r1/users/u1')
    expect(data).toEqual({ lastSeen: 'SERVER_TS' })
  })

  it('setRevealed escribe el booleano pedido en la sala', async () => {
    await setRevealed('r1', true)
    const [target, data] = calls.update[0] as [{ path: string }, unknown]
    expect(target.path).toBe('rooms/r1')
    expect(data).toEqual({ revealed: true })
  })

  it('setRoomName recorta y, vacío, vuelve a «Retro»', async () => {
    await setRoomName('r1', ' Planning ')
    await setRoomName('r1', '  ')
    expect(calls.update.map((c) => c[1])).toEqual([{ name: 'Planning' }, { name: 'Retro' }])
  })
})
