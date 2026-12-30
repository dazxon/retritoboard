import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RoomUser } from './types'

// Se falsea sólo el borde (Firestore): se mira qué se escribe y dónde.
const calls = vi.hoisted(() => ({
  update: [] as unknown[][],
  batch: [] as unknown[][],
  commits: 0,
}))
vi.mock('./firebase', () => ({ db: 'DB' }))
vi.mock('nanoid', () => ({ nanoid: () => 'ronda1' }))
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  updateDoc: async (...a: unknown[]) => void calls.update.push(a),
  writeBatch: () => ({
    update: (...a: unknown[]) => void calls.batch.push(a),
    commit: async () => void calls.commits++,
  }),
  increment: (n: number) => ({ increment: n }),
  deleteField: () => 'DELETE_FIELD',
  FieldPath: class {
    segments: string[]
    constructor(...s: string[]) {
      this.segments = s
    }
  },
}))
const { sumVotes, tallyVotes, votesOf, openVoting, closeVoting, clearVoting, castVote } =
  await import('./voting')

beforeEach(() => {
  calls.update.length = 0
  calls.batch.length = 0
  calls.commits = 0
})

const live = new Set(['a', 'b'])

function user(id: string, votes?: RoomUser['votes']) {
  return { id, name: id, votes } as RoomUser & { id: string }
}

describe('votesOf', () => {
  it('sin votos o de otra ronda: vacio', () => {
    expect(votesOf(undefined, 'r1', live)).toEqual({})
    expect(votesOf(user('u'), 'r1', live)).toEqual({})
    expect(votesOf(user('u', { round: 'r0', byCard: { a: 2 } }), 'r1', live)).toEqual({})
  })
  it('ignora tarjetas borradas y contadores en cero o negativos', () => {
    const u = user('u', { round: 'r1', byCard: { a: 2, b: 0, borrada: 3, c: -1 } })
    expect(votesOf(u, 'r1', live)).toEqual({ a: 2 })
  })
})

describe('sumVotes', () => {
  it('suma los votos de una persona', () => {
    expect(sumVotes({ a: 2, b: 3 })).toBe(5)
    expect(sumVotes({})).toBe(0)
  })
})

describe('tallyVotes', () => {
  it('totaliza por tarjeta solo la ronda actual', () => {
    const users = [
      user('u1', { round: 'r1', byCard: { a: 2, b: 1 } }),
      user('u2', { round: 'r1', byCard: { a: 1 } }),
      user('u3', { round: 'r0', byCard: { b: 3 } }),
      user('u4'),
    ]
    const totals = tallyVotes(users, 'r1', live)
    expect(Object.fromEntries(totals)).toEqual({ a: 3, b: 1 })
  })
})

describe('openVoting', () => {
  it('abre una ronda nueva con 5 votos por persona y hasta 3 por tarjeta', async () => {
    await openVoting('r1')
    expect(calls.update).toEqual([
      [
        { path: 'rooms/r1' },
        { voting: { state: 'open', round: 'ronda1', votesPerPerson: 5, maxPerCard: 3 } },
      ],
    ])
  })
})

describe('clearVoting', () => {
  it('saca la votación de la sala', async () => {
    await clearVoting('r1')
    expect(calls.update).toEqual([[{ path: 'rooms/r1' }, { voting: 'DELETE_FIELD' }]])
  })
})

describe('castVote', () => {
  const base = { roomId: 'r1', uid: 'u1', round: 'r2', cardId: 'a' }

  it('el primer voto de la ronda pisa los votos de la ronda anterior', async () => {
    await castVote({ ...base, myRound: 'r1', delta: 1 })
    expect(calls.update).toEqual([
      [
        { path: 'rooms/r1/users/u1' },
        { votes: { round: 'r2', byCard: { a: 1 } } },
      ],
    ])
  })
  it('sacar un voto sin haber votado en esta ronda no escribe nada', async () => {
    await castVote({ ...base, myRound: undefined, delta: -1 })
    expect(calls.update).toEqual([])
  })
  it('en la misma ronda suma o resta sólo esa tarjeta', async () => {
    await castVote({ ...base, myRound: 'r2', delta: 1 })
    await castVote({ ...base, myRound: 'r2', delta: -1 })
    const [first, second] = calls.update
    expect(first[0]).toEqual({ path: 'rooms/r1/users/u1' })
    expect((first[1] as { segments: string[] }).segments).toEqual(['votes', 'byCard', 'a'])
    expect(first[2]).toEqual({ increment: 1 })
    expect(second[2]).toEqual({ increment: -1 })
  })
})

describe('closeVoting', () => {
  const card = (id: string, columnId: string, order: number, deleted = false) =>
    ({ id, columnId, order, deleted }) as never

  it('cierra y reordena cada columna de más a menos votada, sin tocar accionables ni borradas', async () => {
    await closeVoting({
      roomId: 'r1',
      cards: [
        card('a', 'c1', 1000),
        card('b', 'c1', 2000),
        card('c', 'c1', 3000),
        card('x', 'acc', 1000),
        card('y', 'acc', 2000),
        card('del', 'c1', 4000, true),
      ],
      totals: new Map([
        ['c', 5],
        ['b', 2],
        ['y', 9],
        ['del', 99],
      ]),
      skipColumnId: 'acc',
    })
    expect(calls.commits).toBe(1)
    expect(calls.batch).toEqual([
      [{ path: 'rooms/r1' }, { 'voting.state': 'closed' }],
      [{ path: 'rooms/r1/cards/c' }, { order: 1000 }],
      [{ path: 'rooms/r1/cards/a' }, { order: 3000 }],
    ])
  })
  it('con empate queda el orden que tenían', async () => {
    await closeVoting({
      roomId: 'r1',
      cards: [card('a', 'c1', 30), card('b', 'c1', 10), card('c', 'c1', 20)],
      totals: new Map(),
      skipColumnId: null,
    })
    expect(calls.batch).toEqual([
      [{ path: 'rooms/r1' }, { 'voting.state': 'closed' }],
      [{ path: 'rooms/r1/cards/b' }, { order: 1000 }],
      [{ path: 'rooms/r1/cards/c' }, { order: 2000 }],
      [{ path: 'rooms/r1/cards/a' }, { order: 3000 }],
    ])
  })
})
