import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let store: Map<string, string>
let drafts: typeof import('./drafts')

// Recargar la página: lo de memoria se pierde, localStorage queda
async function reload() {
  vi.resetModules()
  drafts = await import('./drafts')
}

beforeEach(async () => {
  store = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  })
  await reload()
})
afterEach(() => vi.unstubAllGlobals())

describe('borradores', () => {
  it('lo escrito sigue al recargar, cada columna y sala por separado', async () => {
    drafts.saveDraft('sala', 'a', 'a medio escri')
    await reload()
    expect(drafts.restoreDraft('sala', 'a')).toBe('a medio escri')
    expect(drafts.restoreDraft('sala', 'b')).toBe('')
    expect(drafts.restoreDraft('otra', 'a')).toBe('')
  })

  it('al vaciarlo no queda nada guardado', () => {
    drafts.saveDraft('sala', 'a', 'algo')
    drafts.saveDraft('sala', 'a', '  ')
    expect(store.size).toBe(0)
  })

  it('una tarjeta sin confirmar vuelve al recargar, junto con lo que seguía', async () => {
    drafts.trackPending('sala', 'a', 'Primera')
    drafts.trackPending('sala', 'a', 'Segunda')
    drafts.saveDraft('sala', 'a', 'Terc')
    await reload()
    expect(drafts.restoreDraft('sala', 'a')).toBe('Primera\nSegunda\nTerc')
    expect(drafts.restoreDraft('sala', 'a')).toBe('Primera\nSegunda\nTerc')
  })

  it('una confirmada no vuelve', async () => {
    const done = drafts.trackPending('sala', 'a', 'Primera')
    done()
    await reload()
    expect(drafts.restoreDraft('sala', 'a')).toBe('')
    expect(store.size).toBe(0)
  })

  it('salir de la sala y volver sin recargar no la duplica', () => {
    drafts.trackPending('sala', 'a', 'Primera')
    expect(drafts.restoreDraft('sala', 'a')).toBe('')
  })

  it('no rompe con datos rotos ni con localStorage bloqueado', () => {
    store.set('retritoboard:draft:sala:a', '{roto')
    expect(drafts.restoreDraft('sala', 'a')).toBe('')
    const fail = () => {
      throw new Error('bloqueado')
    }
    vi.stubGlobal('localStorage', { getItem: fail, setItem: fail, removeItem: fail })
    expect(() => drafts.saveDraft('sala', 'a', 'x')).not.toThrow()
    expect(() => drafts.trackPending('sala', 'a', 'x')()).not.toThrow()
  })
})
