import { devices, expect, test, type Page } from '@playwright/test'

// En el teléfono los controles de la sala quedan a mano: abajo cuando está
// parado y en el encabezado cuando está acostado, donde se ven las tarjetas.

const { userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['iPhone 15']
const UPRIGHT = { width: 393, height: 852 }
const FLAT = { width: 852, height: 393 }
test.use({ viewport: UPRIGHT, userAgent, deviceScaleFactor, isMobile, hasTouch })

async function room(page: Page, cards: number) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Crear sala' }).tap()
  await page.waitForURL(/#\/room\//)
  await page.getByPlaceholder('Tu nombre').fill('Ana')
  await page.getByRole('button', { name: 'Entrar' }).tap()
  const input = page.getByPlaceholder('Escribí una tarjeta…').first()
  for (let i = 1; i <= cards; i++) {
    await input.fill(`Tarjeta ${i}`)
    await page.getByRole('button', { name: 'Agregar', exact: true }).tap()
    await expect(page.getByText(`Tarjeta ${i}`, { exact: true })).toBeVisible()
  }
}

const scrollY = (page: Page) => page.evaluate(() => window.scrollY)

test('parado: los controles siguen a la vista al bajar y cambiar de columna sube', async ({ page }) => {
  await room(page, 12)
  const first = (await page.getByText('Tarjeta 1', { exact: true }).boundingBox())!
  expect(first.y).toBeLessThan(UPRIGHT.height / 2)

  await page.evaluate(() => window.scrollTo(0, 900))
  await expect(page.getByRole('timer')).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Copiar link de la sala' })).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'Revelar' }).tap()
  for (const name of ['Ocultar', 'Presentar', 'Votar']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })
  }

  // La otra columna está vacía: si no subiera, no se vería nada
  await page.evaluate(() => window.scrollTo(0, 900))
  const chip = page.getByRole('navigation', { name: 'Columnas' }).getByRole('button', { name: /Lo que mejorar/ })
  await chip.tap()
  await expect(chip).toHaveAttribute('aria-current', 'true')
  await expect(page.getByLabel('Nueva tarjeta en Lo que mejorar')).toBeInViewport({ ratio: 1 })
  expect(await scrollY(page)).toBeLessThan(200)
})

test('deslizar a una columna corta no deja la pantalla vacía', async ({ page }) => {
  await room(page, 12)
  await page.evaluate(() => window.scrollTo(0, 900))
  await page.locator('[data-column-id]').first().evaluate((col) => {
    col.parentElement!.scrollLeft = col.clientWidth
  })
  await expect(page.getByLabel('Nueva tarjeta en Lo que mejorar')).toBeInViewport({ ratio: 1 })
})

test('acostado: se ven tarjetas en todas las etapas y los controles arriba', async ({ page }) => {
  await room(page, 4)
  await page.setViewportSize(FLAT)
  const card = page.getByText('Tarjeta 1', { exact: true })
  const inView = async () => {
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(card).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('timer')).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  }
  await inView()
  await page.getByRole('button', { name: 'Revelar' }).tap()
  await inView()
  await page.getByRole('button', { name: 'Votar', exact: true }).first().tap()
  await expect(page.getByText('Votación abierta.')).toBeVisible()
  await inView()
  await page.getByRole('button', { name: 'Cerrar votación' }).tap()
  await page.getByRole('button', { name: 'Presentar', exact: true }).tap()
  await expect(page.getByRole('region', { name: 'Ronda de presentación' })).toBeVisible()
  await inView()
  await page.evaluate(() => window.scrollTo(0, 400))
  await expect(page.getByRole('button', { name: 'Terminar ronda' })).toBeInViewport({ ratio: 1 })
})

test('los participantes suben desde abajo y elegir uno filtra', async ({ page }) => {
  await room(page, 1)
  await page.getByRole('button', { name: 'Mostrar participantes' }).tap()
  const sheet = page.getByRole('dialog', { name: 'Participantes' })
  await sheet.getByRole('button', { name: /^Ana/ }).tap()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByTitle('Quitar filtro de Ana')).toBeVisible()
})

test('editar y eliminar una tarjeta no quedan pegados', async ({ page }) => {
  await room(page, 2)
  const options = page.getByRole('button', { name: 'Opciones de la tarjeta', exact: true })
  const copy = page.getByRole('button', { name: 'Copiar a accionables', exact: true })
  for (const button of [options.first(), copy.first()]) {
    const box = (await button.boundingBox())!
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
  }
  // Eliminar no está suelto en la tarjeta: hay que abrir las opciones
  await expect(page.getByRole('button', { name: 'Eliminar', exact: true })).toHaveCount(0)

  await options.first().tap()
  const sheet = page.getByRole('dialog', { name: 'Opciones de la tarjeta', exact: true })
  await sheet.getByRole('button', { name: 'Editar' }).tap()
  await expect(sheet).toHaveCount(0)
  const editor = page.getByRole('textbox', { name: 'Editar tarjeta' })
  await expect(editor).toBeFocused()
  await editor.fill('Tarjeta corregida')
  await page.getByRole('button', { name: 'Guardar' }).tap()
  await expect(editor).toHaveCount(0)

  // Sin el aviso, que también la nombra
  const card = page.locator('[data-column-cards]').getByText('Tarjeta corregida')
  await options.first().tap()
  await sheet.getByRole('button', { name: 'Eliminar' }).tap()
  await expect(card).toHaveCount(0)
  await page.getByRole('button', { name: 'Deshacer' }).tap()
  await expect(card).toBeVisible()
})
