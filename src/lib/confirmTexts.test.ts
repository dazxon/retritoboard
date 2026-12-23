import { describe, expect, it } from 'vitest'
import { cardDeletedToast, deleteColumnBody, revoteBody } from './confirmTexts'

describe('deleteColumnBody', () => {
  it('columna vacía: no habla de tarjetas perdidas', () => {
    expect(deleteColumnBody(0, 0)).toEqual({
      main: 'No tiene tarjetas. Desaparece para todos.',
      filterNote: null,
    })
  })

  it('singular y plural', () => {
    expect(deleteColumnBody(1, 1).main).toContain('junto con su única tarjeta.')
    expect(deleteColumnBody(5, 5).main).toContain('junto con sus 5 tarjetas.')
    expect(deleteColumnBody(5, 5).filterNote).toBeNull()
  })

  it('con filtro avisa que se eliminan todas, no solo las que se ven', () => {
    expect(deleteColumnBody(3, 1).main).toContain('sus 3 tarjetas')
    expect(deleteColumnBody(3, 1).filterNote).toBe(
      'Con el filtro ves solo 1, pero se eliminan todas.',
    )
    expect(deleteColumnBody(3, 0).filterNote).toBe(
      'Con el filtro no ves ninguna, pero se eliminan igual.',
    )
    expect(deleteColumnBody(1, 0).filterNote).toBe(
      'Con el filtro no ves ninguna, pero se elimina igual.',
    )
  })
})

describe('revoteBody', () => {
  it('cuenta los votos que se pierden', () => {
    expect(revoteBody(1)).toMatch(/^Se descarta el único voto /)
    expect(revoteBody(12)).toMatch(/^Se descartan los 12 votos /)
  })
})

describe('cardDeletedToast', () => {
  it('dice de quién era si no es propia', () => {
    expect(cardDeletedToast({ own: true, authorName: 'Ana', content: 'Hola' })).toEqual({
      message: 'Tarjeta eliminada',
      detail: 'Hola',
    })
    expect(
      cardDeletedToast({ own: false, authorName: 'Caro', content: 'x' }).message,
    ).toBe('Tarjeta de Caro eliminada')
  })

  it('una tarjeta solo con GIF', () => {
    expect(cardDeletedToast({ own: true, authorName: 'Ana', content: '' }).detail).toBe('GIF')
  })
})
