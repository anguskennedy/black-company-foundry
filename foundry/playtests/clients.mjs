import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'

export async function clearGraphicsWarning(page) {
  // Dismiss only the software rendering warning from headless Chromium.
  const warning = page
    .locator('#notifications .notification')
    .filter({ hasText: /hardware acceleration/i })
  if (await warning.count()) await warning.first().click()
}

export async function clients({ url, world, version }) {
  const errors = []
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] })
  const contexts = []
  async function login(who) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } })
    contexts.push(context)
    await context.route('**/*', (route) =>
      route
        .request()
        .url()
        .startsWith(url + '/')
        ? route.continue()
        : route.abort(),
    )
    const page = await context.newPage()
    page.setDefaultTimeout(22000)
    page.setDefaultNavigationTimeout(60000)
    const tour = page.locator('.step-button[data-action="exit"]')
    await page.addLocatorHandler(tour, () => tour.click())
    page.on('pageerror', (e) => errors.push(who + ' · ' + e.message.slice(0, 160)))
    await page.goto(url + '/join')
    await page.locator('#join-username').selectOption({ label: who })
    await page.locator('form[name=join] button[type=submit]').click()
    await page.waitForURL('**/game')
    // Core can accept a join before the invitation links have finished loading.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await page.waitForFunction(() => globalThis.game?.ready, undefined, { timeout: 15000 })
        break
      } catch (e) {
        if (
          e.name !== 'TimeoutError' ||
          attempt === 2 ||
          errors.some((err) => !err.includes('[ReleaseData] validation'))
        )
          throw e
        errors.length = 0
        await page.reload()
      }
    }
    assert.deepEqual(
      await page.evaluate(() => [game.world.id, game.system.version, game.user.name]),
      [world, version, who],
    )
    console.log('Connected', who)
    return page
  }
  return { login, browser, contexts, errors }
}
