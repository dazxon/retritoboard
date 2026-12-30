/// <reference lib="dom" />
import { devices, expect, test } from '@playwright/test'

// Al abrir se ve algo mientras baja el código, y nada queda abajo del reloj, el
// recorte ni la barra de inicio del iPhone.

const { userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['iPhone 15']
test.use({ viewport: { width: 393, height: 852 }, userAgent, deviceScaleFactor, isMobile, hasTouch })

test('mientras baja el código no queda en blanco', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(/assets\/index-.*\.js/, async (route) => {
    await held
    await route.continue()
  })
  await page.goto('./', { waitUntil: 'commit' })
  await expect(page.getByText('Abriendo retritoboard…')).toBeVisible()
  release()
  await expect(page.getByRole('button', { name: 'Crear sala' })).toBeVisible()
  await expect(page.getByText('Abriendo retritoboard…')).toHaveCount(0)
})

test('los controles respetan los bordes del iPhone', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Crear sala' }).tap()
  await page.waitForURL(/#\/room\//)
  await page.getByPlaceholder('Tu nombre').fill('Ana')
  await page.getByRole('button', { name: 'Entrar' }).tap()
  const timer = page.getByRole('timer')
  await expect(timer).toBeVisible()

  const cdp = await page.context().newCDPSession(page)
  const views = [
    { width: 393, height: 852, insets: { top: 59, bottom: 34, left: 0, right: 0 } },
    { width: 852, height: 393, insets: { top: 0, bottom: 21, left: 59, right: 59 } },
  ]
  for (const { width, height, insets } of views) {
    await page.setViewportSize({ width, height })
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets })
    for (const target of [
      timer,
      page.getByRole('link', { name: /Ir al inicio/ }),
      page.getByRole('button', { name: 'Revelar' }),
      page.getByRole('button', { name: /Tema actual/ }),
    ]) {
      await expect
        .poll(async () => {
          const box = (await target.boundingBox())!
          return (
            box.x >= insets.left &&
            box.y >= insets.top &&
            box.x + box.width <= width - insets.right &&
            box.y + box.height <= height - insets.bottom
          )
        })
        .toBe(true)
    }
  }
})
