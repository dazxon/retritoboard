import { expect, test, type Page } from '@playwright/test'

// Lo irreversible pregunta con un diálogo propio; lo que se puede revertir se
// hace directo y ofrece Deshacer. En ningún caso sale un cartel del navegador.

async function room(page: Page) {
  page.on('dialog', (d) => {
    throw new Error(`Cartel nativo del navegador: ${d.message()}`)
  })
  await page.goto('./')
  await page.getByPlaceholder('Nombre de la retro (opcional)').fill('Sprint 42')
  await page.getByRole('button', { name: 'Crear sala' }).click()
  await page.waitForURL(/#\/room\//)
  await page.getByPlaceholder('Tu nombre').fill('Ana')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByPlaceholder('Escribí una tarjeta…').first()).toBeVisible()
}

async function addCard(page: Page, column: number, text: string) {
  const input = page.getByPlaceholder('Escribí una tarjeta…').nth(column)
  await input.fill(text)
  await input.press('Enter')
  await expect(page.getByText(text, { exact: true })).toBeVisible()
}

test('eliminar columna: se puede cancelar de todas las formas y con teclado', async ({ page }) => {
  await room(page)
  const heading = page.getByRole('heading', { name: 'Lo que mejorar' })
  const trash = page.getByRole('button', { name: 'Eliminar columna' }).nth(1)
  const dialog = page.getByRole('alertdialog')

  // Abierto con teclado: arranca en Cancelar, el foco no se escapa y vuelve
  await trash.focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toContainText('No tiene tarjetas')
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(trash).toBeFocused()

  await trash.click()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  await trash.click()
  await expect(dialog).toBeVisible()
  await page.mouse.click(5, 5) // el fondo
  await expect(dialog).toHaveCount(0)
  await expect(heading).toBeVisible()

  await trash.click()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: 'Eliminar columna' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(heading).toHaveCount(0)
})

test('eliminar tarjeta es directo y se puede deshacer', async ({ page }) => {
  await room(page)
  await addCard(page, 0, 'Uno')
  await addCard(page, 0, 'Dos')
  const card = page.getByText('Uno', { exact: true }).and(page.locator('p.text-body'))

  await card.hover()
  await page.getByRole('button', { name: 'Eliminar', exact: true }).first().click()
  await expect(card).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: 'Tarjeta eliminada' })).toBeVisible()

  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(card).toBeVisible()
  await expect(page.getByText('Tarjeta eliminada')).toHaveCount(0)
  // En el mismo lugar que antes
  const dos = page.getByText('Dos', { exact: true })
  expect((await card.boundingBox())!.y).toBeLessThan((await dos.boundingBox())!.y)
})

test('votos y presentación: deshacer, y confirmar antes de votar de nuevo', async ({ page }) => {
  await room(page)
  await addCard(page, 0, 'Uno')
  await page.getByRole('button', { name: 'Revelar' }).click()

  // Salir de la presentación sin terminar se puede deshacer
  await page.getByRole('button', { name: 'Presentar' }).click()
  const round = page.getByRole('region', { name: 'Ronda de presentación' })
  await expect(round).toBeVisible()
  await page.getByRole('button', { name: 'Salir de la presentación' }).click()
  await expect(round).toHaveCount(0)
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(round).toBeVisible()
  await page.getByRole('button', { name: 'Salir de la presentación' }).click()

  await page.getByRole('button', { name: 'Votar', exact: true }).click()
  // El de la tarjeta: con un nombre suelto caía en el del encabezado, que cierra la votación
  await page.getByTitle('Votar esta tarjeta').click()
  await expect(page.getByText('4 de 5')).toBeVisible()
  await page.getByRole('button', { name: 'Cerrar votación' }).click()

  await page.getByRole('button', { name: 'Quitar votos' }).click()
  await expect(page.getByText('Votación cerrada.')).toHaveCount(0)
  await page
    .getByRole('status')
    .locator('div', { hasText: 'Se quitaron los votos' })
    .getByRole('button', { name: 'Deshacer' })
    .first()
    .click()
  await expect(page.getByText('Votación cerrada.')).toBeVisible()

  await page.getByRole('button', { name: 'Votar de nuevo' }).click()
  const dialog = page.getByRole('alertdialog', { name: '¿Votar de nuevo?' })
  await expect(dialog).toContainText('Se descarta el único voto')
  await dialog.getByRole('button', { name: 'Votar de nuevo' }).click()
  await expect(page.getByText('5 de 5')).toBeVisible()
})

test('olvidar una sala reciente se puede deshacer', async ({ page }) => {
  await room(page)
  await page.getByRole('link', { name: /Ir al inicio/ }).click()
  const item = page.getByRole('listitem').filter({ hasText: 'Sprint 42' })
  await item.hover()
  await page.getByRole('button', { name: 'Olvidar Sprint 42' }).click()
  await expect(item).toHaveCount(0)
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(item).toBeVisible()
})
