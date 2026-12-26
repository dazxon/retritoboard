import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// El módulo lee la key al cargarse y tiene un caché en memoria: cada test
// lo importa de nuevo con la key que necesita.
async function load(key: string | undefined) {
  vi.resetModules()
  vi.stubEnv('VITE_GIPHY_API_KEY', key ?? '')
  return import('./giphy')
}

const item = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  title: `gif ${id}`,
  images: {
    fixed_height: { url: `https://g/${id}.gif`, webp: `https://g/${id}.webp`, width: '200', height: '150' },
    fixed_height_small: { url: `https://g/${id}-s.gif`, webp: `https://g/${id}-s.webp`, width: '100', height: '75' },
    ...over,
  },
})

const okResponse = (data: unknown[]) => ({ ok: true, status: 200, json: async () => ({ data }) })

let fetchMock: ReturnType<typeof vi.fn>
beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('searchGifs', () => {
  it('sin API key no sale a la red y devuelve vacío', async () => {
    const { searchGifs, GIPHY_ENABLED } = await load(undefined)
    expect(GIPHY_ENABLED).toBe(false)
    expect(await searchGifs('gato')).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('busca con la query codificada, rating pg-13 y el límite pedido', async () => {
    const { searchGifs } = await load('KEY')
    fetchMock.mockResolvedValue(okResponse([]))
    await searchGifs('  café & té ', 10)
    const url = new URL(fetchMock.mock.calls[0][0] as string)
    expect(url.pathname).toBe('/v1/gifs/search')
    expect(url.searchParams.get('q')).toBe('café & té')
    expect(url.searchParams.get('limit')).toBe('10')
    expect(url.searchParams.get('rating')).toBe('pg-13')
    expect(url.searchParams.get('api_key')).toBe('KEY')
  })

  it('sin texto pide los trending, también pg-13', async () => {
    const { searchGifs } = await load('KEY')
    fetchMock.mockResolvedValue(okResponse([]))
    await searchGifs('   ')
    const url = new URL(fetchMock.mock.calls[0][0] as string)
    expect(url.pathname).toBe('/v1/gifs/trending')
    expect(url.searchParams.get('rating')).toBe('pg-13')
  })

  it('mapea al formato propio, prefiriendo webp y con tamaño numérico', async () => {
    const { searchGifs } = await load('KEY')
    fetchMock.mockResolvedValue(okResponse([item('a')]))
    expect(await searchGifs('x')).toEqual([
      { id: 'a', title: 'gif a', previewUrl: 'https://g/a-s.webp', embedUrl: 'https://g/a.webp', width: 200, height: 150 },
    ])
  })

  it('sin webp usa el gif, y un tamaño ilegible queda en 0', async () => {
    const { searchGifs: s2 } = await load('KEY')
    fetchMock.mockResolvedValue(
      okResponse([
        item('b', {
          fixed_height: { url: 'https://g/b.gif', width: 'raro', height: '' },
          fixed_height_small: { url: 'https://g/b-s.gif', width: '1', height: '1' },
        }),
      ]),
    )
    const [g] = await s2('z')
    expect(g).toMatchObject({ embedUrl: 'https://g/b.gif', previewUrl: 'https://g/b-s.gif', width: 0, height: 0 })
  })

  it('repetir la búsqueda (aun con otras mayúsculas) sale del caché y no gasta cupo', async () => {
    const { searchGifs } = await load('KEY')
    fetchMock.mockResolvedValue(okResponse([item('a')]))
    await searchGifs('Gato')
    await searchGifs('gato ')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('un error no se cachea: el reintento vuelve a pedir', async () => {
    const { searchGifs } = await load('KEY')
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500 })
    await expect(searchGifs('gato')).rejects.toMatchObject({ status: 500 })
    fetchMock.mockResolvedValueOnce(okResponse([item('a')]))
    expect(await searchGifs('gato')).toHaveLength(1)
  })

  it('429 avisa que GIPHY está limitando', async () => {
    const { searchGifs } = await load('KEY')
    fetchMock.mockResolvedValue({ ok: false, status: 429 })
    await expect(searchGifs('x')).rejects.toThrow('limitando')
  })

  it('si falla la red tira GiphyError con status 0', async () => {
    const { searchGifs, GiphyError } = await load('KEY')
    fetchMock.mockRejectedValue(new TypeError('offline'))
    const err = await searchGifs('x').catch((e) => e)
    expect(err).toBeInstanceOf(GiphyError)
    expect(err.status).toBe(0)
    expect(err.message).toBe('No se pudieron cargar los GIFs.')
  })

  it('una respuesta sin data da lista vacía', async () => {
    const { searchGifs } = await load('KEY')
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })
    expect(await searchGifs('x')).toEqual([])
  })
})
