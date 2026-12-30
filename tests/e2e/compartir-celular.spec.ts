/// <reference lib="dom" />
import { devices, expect, test, type Page } from '@playwright/test'

// En el teléfono se comparte con el menú del sistema. Chromium de escritorio no
// lo tiene: se reemplaza por uno que anota lo que recibe.

const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['iPhone 15']
test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch })

type Shared = { title?: string; url?: string; files?: { name: string; type: string; size: number }[] }

async function room(page: Page, outcome: 'ok' | 'AbortError' | 'NotAllowedError') {
  await page.addInitScript((result) => {
    const calls: unknown[] = []
    Object.assign(window, { shared: calls })
    Object.assign(navigator, {
      canShare: () => true,
      share: async (data: ShareData) => {
        calls.push({
          ...data,
          files: data.files?.map((f) => ({ name: f.name, type: f.type, size: f.size })),
        })
        if (result !== 'ok') throw new DOMException('x', result)
      },
    })
  }, outcome)
  await page.goto('./')
  await page.getByPlaceholder('Nombre de la retro (opcional)').fill('Sprint 42')
  await page.getByRole('button', { name: 'Crear sala' }).tap()
  await page.waitForURL(/#\/room\//)
  await page.getByPlaceholder('Tu nombre').fill('Ana')
  await page.getByRole('button', { name: 'Entrar' }).tap()
}
const shared = (page: Page) =>
  page.evaluate(() => (window as unknown as { shared: Shared[] }).shared)

test('invitar y compartir accionables abren el menú del teléfono', async ({ page }) => {
  await room(page, 'ok')
  await page.getByRole('button', { name: 'Invitar a la sala' }).tap()
  expect(await shared(page)).toEqual([{ title: 'Sprint 42', url: page.url(), files: undefined }])

  await page.getByRole('navigation', { name: 'Columnas' }).getByRole('button', { name: /Accionables/ }).tap()
  const input = page.getByLabel('Nueva tarjeta en Accionables')
  await input.fill('Automatizar el deploy')
  await input.press('Enter')
  await page.getByRole('button', { name: 'Compartir accionables como imagen' }).tap()
  const sheet = page.getByRole('dialog', { name: /Compartir accionables/ })
  await sheet.getByRole('button', { name: 'Compartir', exact: true }).tap()
  const [, image] = await shared(page)
  expect(image.files).toHaveLength(1)
  expect(image.files![0].name).toMatch(/^accionables-.*\.png$/)
  expect(image.files![0].size).toBeGreaterThan(1000)
})

test('cerrar el menú no copia; si falla, copia, y si tampoco puede lo dice', async ({ page }) => {
  await room(page, 'AbortError')
  const invite = page.getByRole('button', { name: 'Invitar a la sala' })
  await page.evaluate(() => {
    Object.assign(navigator.clipboard, { writeText: () => Promise.reject(new Error('x')) })
  })
  await invite.tap()
  await expect.poll(async () => (await shared(page)).length).toBe(1)
  await expect(page.getByText('No se pudo copiar el link')).toHaveCount(0)

  await page.evaluate(() => {
    Object.assign(navigator, { share: () => Promise.reject(new DOMException('x', 'NotAllowedError')) })
  })
  await invite.tap()
  await expect(page.getByText('No se pudo copiar el link')).toBeVisible()
  await expect(page.getByRole('status').getByText(page.url())).toBeVisible()
})
