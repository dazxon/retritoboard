import { afterEach, expect, test, vi } from 'vitest'
import { canShareImage, canShareLink, share } from './share'

afterEach(() => vi.unstubAllGlobals())

test('sin menú del sistema no se ofrece compartir', () => {
  vi.stubGlobal('navigator', {})
  expect(canShareLink()).toBe(false)
  expect(canShareImage()).toBe(false)
})

test('compartir un link no alcanza para compartir imágenes', () => {
  vi.stubGlobal('navigator', { share: vi.fn(), canShare: () => false })
  expect(canShareLink()).toBe(true)
  expect(canShareImage()).toBe(false)
})

test('cerrar el menú no es un error', async () => {
  const abort = Object.assign(new Error('x'), { name: 'AbortError' })
  const go = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(abort).mockRejectedValueOnce(new Error('x'))
  vi.stubGlobal('navigator', { share: go })
  expect(await share({ url: 'https://ejemplo.test' })).toBe('shared')
  expect(await share({ url: 'https://ejemplo.test' })).toBe('cancelled')
  expect(await share({ url: 'https://ejemplo.test' })).toBe('failed')
})
