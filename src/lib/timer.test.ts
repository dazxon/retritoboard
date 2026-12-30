import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'

// Se falsea sólo el borde (Firestore y el reloj): se mira qué se escribe y dónde.
const calls = vi.hoisted(() => ({ update: [] as unknown[][] }))

vi.mock('./firebase', () => ({ db: 'DB' }))
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  updateDoc: async (...a: unknown[]) => void calls.update.push(a),
  Timestamp: { fromMillis: (ms: number) => ({ millis: ms }) },
}))

import { pauseTimer, resetTimer, startTimer } from './timer'

beforeEach(() => {
  calls.update.length = 0
  vi.useFakeTimers()
  vi.setSystemTime(1_000_000)
})
afterEach(() => vi.useRealTimers())

describe('startTimer', () => {
  it('arranca corriendo y vence la duración pedida después de ahora', async () => {
    await startTimer('r1', 90)
    expect(calls.update).toEqual([
      [
        { path: 'rooms/r1' },
        { timer: { state: 'running', endsAt: { millis: 1_000_000 + 90_000 }, durationSec: 90 } },
      ],
    ])
  })
})

describe('pauseTimer', () => {
  it('queda quieto, sin hora de fin, con lo que faltaba redondeado', async () => {
    await pauseTimer('r1', 41.6)
    expect(calls.update[0][1]).toEqual({
      timer: { state: 'idle', endsAt: null, durationSec: 42 },
    })
  })
  it('nunca guarda un tiempo restante negativo', async () => {
    await pauseTimer('r1', -3)
    expect(calls.update[0][1]).toEqual({
      timer: { state: 'idle', endsAt: null, durationSec: 0 },
    })
  })
})

describe('resetTimer', () => {
  it('vuelve a 10 minutos quieto si no se pide otra cosa', async () => {
    await resetTimer('r1')
    expect(calls.update[0][1]).toEqual({
      timer: { state: 'idle', endsAt: null, durationSec: 600 },
    })
  })
  it('respeta la duración pedida', async () => {
    await resetTimer('r1', 300)
    expect(calls.update[0][1]).toEqual({
      timer: { state: 'idle', endsAt: null, durationSec: 300 },
    })
  })
})
