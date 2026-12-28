import { expect, test, type Page } from '@playwright/test'

// Sin señal: avisa en vez de decir que la sala no existe, y lo escrito no se
// pierde. Se corta solo Firestore, así la página igual se puede recargar.

const FIRESTORE = /127\.0\.0\.1:8080/
const AUTH = /127\.0\.0\.1:9099/

async function room(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Crear sala' }).click()
  await page.waitForURL(/#\/room\//)
  await page.getByPlaceholder('Tu nombre').fill('Ana')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByPlaceholder('Escribí una tarjeta…').first()).toBeVisible()
}

test('se corta con la sala abierta: avisa y al volver se va', async ({ page, context }) => {
  await room(page)
  const notice = page.getByText('Sin conexión', { exact: true })
  await expect(notice).toHaveCount(0)
  await context.setOffline(true)
  await expect(notice).toBeVisible({ timeout: 20_000 })
  // La sala sigue abierta y se puede escribir
  const input = page.getByPlaceholder('Escribí una tarjeta…').first()
  await input.fill('Escrita sin señal')
  await input.press('Enter')
  await expect(page.locator('div.group', { hasText: 'Escrita sin señal' })).toBeVisible()
  await context.setOffline(false)
  await expect(notice).toHaveCount(0, { timeout: 30_000 })
  // Llegó: al recargar está en el tablero y no volvió al cuadro de escritura
  await expect
    .poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes(':draft:')).length), { timeout: 20_000 })
    .toBe(0)
  await page.reload()
  await expect(page.locator('div.group', { hasText: 'Escrita sin señal' })).toHaveCount(1)
  await expect(input).toHaveValue('')
})

test('recargar sin señal: no dice que la sala no existe y lo escrito vuelve', async ({ page }) => {
  await room(page)
  const inputs = page.getByPlaceholder('Escribí una tarjeta…')
  await inputs.nth(1).fill('a medio escri')
  await page.route(FIRESTORE, (r) => r.abort())
  await page.reload()
  await expect(page.getByText('No hay conexión')).toBeVisible({ timeout: 25_000 })
  await expect(page.getByText('Esta sala no existe')).toHaveCount(0)
  await page.unroute(FIRESTORE)
  await expect(inputs.nth(1)).toHaveValue('a medio escri', { timeout: 30_000 })
})

test('una tarjeta que no llegó a salir vuelve al cuadro al recargar', async ({ page, context }) => {
  await room(page)
  const input = page.getByPlaceholder('Escribí una tarjeta…').first()
  await context.setOffline(true)
  await input.fill('No llegó')
  await input.press('Enter')
  await expect(input).toHaveValue('')
  await page.route(FIRESTORE, (r) => r.abort())
  await context.setOffline(false)
  await page.reload()
  await page.unroute(FIRESTORE)
  await expect(input).toHaveValue('No llegó', { timeout: 30_000 })
  await expect(page.locator('div.group p', { hasText: 'No llegó' })).toHaveCount(0)
})

test('primera visita sin señal: entra sola cuando vuelve', async ({ page, browser }) => {
  await room(page)
  const ctx = await browser.newContext()
  const guest = await ctx.newPage()
  await guest.route(AUTH, (r) => r.abort())
  await guest.goto(page.url())
  await expect(guest.getByText('No hay conexión')).toBeVisible({ timeout: 25_000 })
  await guest.unroute(AUTH)
  await expect(guest.getByPlaceholder('Tu nombre')).toBeVisible({ timeout: 20_000 })
})

test('una sala que no existe lo sigue diciendo', async ({ page }) => {
  await page.goto('./#/room/noexiste')
  await expect(page.getByText('Esta sala no existe')).toBeVisible()
})
