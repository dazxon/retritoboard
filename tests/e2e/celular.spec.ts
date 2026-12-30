import { devices, expect, test, type Locator, type Page } from '@playwright/test'

// En el teléfono las opciones son hojas que suben desde abajo: se cierran con
// "atrás" sin salir de la sala, o bajándolas con el dedo.

const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['iPhone 15']
test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch })

async function room(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Crear sala' }).tap()
  await page.waitForURL(/#\/room\//)
  await page.getByPlaceholder('Tu nombre').fill('Ana')
  await page.getByRole('button', { name: 'Entrar' }).tap()
  const input = page.getByPlaceholder('Escribí una tarjeta…').first()
  for (let i = 1; i <= 8; i++) {
    await input.fill(`Tarjeta ${i}`)
    await input.press('Enter')
    await expect(page.getByText(`Tarjeta ${i}`, { exact: true })).toBeVisible()
  }
  await page.getByRole('button', { name: 'Revelar' }).tap()
  await expect(page.getByRole('button', { name: 'Agregar reacción', exact: true })).toHaveCount(8)
}

async function drag(page: Page, sheet: Locator, distance: number) {
  await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
  const box = (await sheet.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + 10
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', dy = 0) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + dy }],
    })
  await send('touchStart')
  for (let i = 1; i <= 10; i++) {
    await send('touchMove', (distance * i) / 10)
    await page.waitForTimeout(20)
  }
  await send('touchEnd')
}

test('atrás cierra la hoja y deja la sala donde estaba', async ({ page }) => {
  await room(page)
  const url = page.url()
  const add = page.getByRole('button', { name: 'Agregar reacción', exact: true }).nth(6)
  await add.scrollIntoViewIfNeeded()
  const scrollY = await page.evaluate(() => window.scrollY)
  expect(scrollY).toBeGreaterThan(0)

  const sheet = page.getByRole('dialog', { name: 'Elegir reacción' })
  for (let i = 0; i < 2; i++) {
    await add.tap()
    await expect(sheet).toBeVisible()
    await expect.poll(async () => {
      const box = (await sheet.boundingBox())!
      return Math.round(box.y + box.height)
    }).toBe(viewport.height)
    // Que no se abra el teclado solo
    await expect(page.getByPlaceholder('Buscar emoji…')).not.toBeFocused()
    await page.goBack()
    await expect(sheet).toHaveCount(0)
    expect(page.url()).toBe(url)
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY)
  }

  // Cerrarla de otra forma no deja un "atrás" de más: el próximo sale de la sala
  await add.tap()
  await sheet.getByRole('group', { name: 'Rápidos' }).getByRole('button').first().tap()
  await expect(sheet).toHaveCount(0)
  await page.waitForFunction(() => !history.state?.sheet)
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Crear sala' })).toBeVisible()
})

test('salir de la sala y volver la deja en la misma tarjeta', async ({ page }) => {
  await room(page)
  await page.getByRole('button', { name: 'Agregar reacción', exact: true }).nth(6).scrollIntoViewIfNeeded()
  const scrollY = await page.evaluate(() => window.scrollY)
  expect(scrollY).toBeGreaterThan(0)
  // Sin tocar el logo con el mouse: Playwright subiría hasta el encabezado
  await page.getByRole('link', { name: /Ir al inicio/ }).evaluate((a: HTMLElement) => a.click())
  await expect(page.getByRole('button', { name: 'Crear sala' })).toBeVisible()
  await page.goBack()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollY)
})

test('bajar la hoja con el dedo la cierra; si se suelta antes, queda', async ({ page }) => {
  await room(page)
  await page.getByRole('button', { name: 'Opciones de la columna' }).first().tap()
  await page.getByRole('button', { name: 'Eliminar columna' }).tap()
  const sheet = page.getByRole('alertdialog')
  await drag(page, sheet, 40)
  await page.waitForTimeout(300)
  await expect(sheet).toBeVisible()
  await drag(page, sheet, 200)
  await expect(sheet).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Lo que estuvo bien' })).toBeVisible()

  await page.getByRole('button', { name: 'Mandar feedback' }).tap()
  const feedback = page.getByRole('dialog', { name: 'Enviar feedback' })
  await expect(feedback.getByRole('textbox')).toBeFocused()
  await drag(page, feedback, 250)
  await expect(feedback).toHaveCount(0)
})
