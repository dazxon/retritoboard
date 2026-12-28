import { describe, expect, it } from 'vitest'
import { addToast, dismissToast, getToasts, MAX_TOASTS, showToast, type Toast } from './toast'

const t = (id: string, key: number): Toast => ({ id, key, message: id })

describe('addToast', () => {
  it('suma al final', () => {
    expect(addToast([t('a', 1)], t('b', 2)).map((x) => x.id)).toEqual(['a', 'b'])
  })

  it('con el mismo id reemplaza en vez de apilar', () => {
    expect(addToast([t('a', 1), t('b', 2)], t('a', 3)).map((x) => x.key)).toEqual([2, 3])
  })

  it('pasado el tope se va el más viejo', () => {
    let list: Toast[] = []
    for (let i = 0; i <= MAX_TOASTS; i++) list = addToast(list, t(`t${i}`, i))
    expect(list).toHaveLength(MAX_TOASTS)
    expect(list[0].id).toBe('t1')
  })

  it('los sticky no se van por el tope', () => {
    let list: Toast[] = [{ ...t('fijo', 100), sticky: true }]
    for (let i = 0; i <= MAX_TOASTS; i++) list = addToast(list, t(`t${i}`, i))
    expect(list.map((x) => x.id)).toEqual(['fijo', 't1', 't2', 't3'])
  })
})

describe('store', () => {
  it('muestra y descarta por id', () => {
    showToast({ id: 'x', message: 'Hola' })
    expect(getToasts().map((x) => x.message)).toEqual(['Hola'])
    dismissToast('otro')
    expect(getToasts()).toHaveLength(1)
    dismissToast('x')
    expect(getToasts()).toEqual([])
  })
})
