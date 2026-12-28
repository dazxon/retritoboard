import { describe, expect, it } from 'vitest'
import { roomStatus } from './connection'

describe('roomStatus', () => {
  it('sin conexión no dice que la sala no existe', () => {
    expect(roomStatus({ exists: false, fromCache: true })).toBe('unreachable')
  })

  it('solo el servidor puede decir que no existe', () => {
    expect(roomStatus({ exists: false, fromCache: false })).toBe('missing')
  })

  it('una sala ya cargada sigue abierta aunque se corte', () => {
    expect(roomStatus({ exists: true, fromCache: true })).toBe('found')
    expect(roomStatus({ exists: true, fromCache: false })).toBe('found')
  })
})
