import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { runnerImport } from 'vite'
import { expect } from '@playwright/test'
import { clients, clearGraphicsWarning } from './clients.mjs'
import { rehearsal } from './local-world.mjs'

const {
  module: { example },
} = await runnerImport(resolve('tests/fixtures.ts'), { configFile: false })
const button = (root, name) => root.getByRole('button', { name, exact: true })
const entry = (page) => page.locator('.bc-enlist .bc-recruit').first()
async function openActors(page) {
  await page.locator('#sidebar-tabs [data-tab="actors"]').first().click()
  await clearGraphicsWarning(page)
  await page.locator('.bc-enlist').first().waitFor()
}

await rehearsal(async (world) => {
  const { login, browser, contexts, errors } = await clients(world)
  try {
    const original = await login('Gamemaster')
    await original.evaluate(async (id) => {
      if (game.world.id !== id || game.actors.size) throw Error('Expected an empty test world')
      await foundry.documents.User.create({ name: 'Rook', role: 1 })
    }, world.world)
    const player = await login('Rook')
    await openActors(player)
    await original.context().close()
    await player.waitForFunction(() => !game.users.activeGM)
    await expect(entry(player)).toHaveText('Enlist a soldier')
    assert.equal(await player.evaluate(() => game.user.can('ACTOR_CREATE')), false)
    await entry(player).click()
    const frame = player.frameLocator('#company-generator iframe')
    await expect(frame.locator('#prompt h1')).toContainText(/Family background/i)
    await expect(frame.locator('.draftStatus')).toContainText('GM')
    const draft = {
      ...example(false, { nickname: 'Finch' }),
      id: crypto.randomUUID(),
      finished: false,
    }
    await frame.locator('#prompt').evaluate((el, value) => {
      const w = el.ownerDocument.defaultView
      w.localStorage.setItem(w.frameElement.company.key, JSON.stringify(value))
    }, draft)
    await button(frame, 'Save & close').click()
    await expect(entry(player)).toHaveText('Resume enlistment')
    await player.reload()
    await player.waitForFunction(() => globalThis.game?.ready, undefined, { timeout: 60000 })
    await openActors(player)
    await expect(entry(player)).toHaveText('Resume enlistment')
    await entry(player).click()
    await expect(frame.locator('.review h1')).toHaveText('Finch')
    await expect(frame.locator('.review')).toContainText('A GM needs to be online')
    await expect(button(frame, 'Join the Company')).toBeDisabled()
    assert.equal(await player.evaluate(() => game.actors.size), 0)
    console.log('First draft saved and resumed without a connected GM')

    const gm = await login('Gamemaster')
    await gm.waitForFunction(() => game.actors.size === 1)
    await player.waitForFunction(() => game.actors.size === 1)
    await expect(frame.locator('.review h1')).toHaveText('Finch')
    await expect(frame.locator('.review')).not.toContainText('A GM needs to be online')
    await button(frame, 'Join the Company').click()
    await gm.waitForFunction(() => game.users.getName('Rook').character?.name === 'Finch')
    await expect(entry(player)).toHaveCount(0)
    assert.equal(await gm.evaluate(() => game.actors.size), 1)
    console.log('GM reconnection issued one sheet and kept the pending draft')

    // Neither clearing an assignment nor losing the original sheet restores first enlistment.
    await gm.evaluate(async () => {
      await game.users.getName('Rook').update({ character: null })
      await game.actors.getName('Finch').delete()
    })
    await player.waitForFunction(() => !game.user.character && !game.actors.size)
    await player.evaluate(async () => {
      await game.user.setFlag('black-company', 'requestRecruit', Date.now())
    })
    await openActors(gm)
    await entry(gm).click()
    const panel = gm.locator('#company-muster')
    await expect(button(panel, 'Allow replacement')).toBeVisible()
    await expect(entry(player)).toHaveCount(0)
    assert.equal(await gm.evaluate(() => game.actors.size), 0)
    await button(panel, 'Allow replacement').click()
    await expect(entry(player)).toHaveText('Enlist a soldier')
    await entry(player).click()
    await expect(frame.locator('#prompt h1')).toContainText(/Family background/i)
    assert.equal(await gm.evaluate(() => game.actors.size), 1)
    assert.deepEqual(errors, [])
    console.log(
      'FIRST SOLDIER PASSED · first draft, reconnect, deletion and GM replacement · ' +
        world.version,
    )
  } catch (error) {
    console.error(errors)
    for (const context of contexts) {
      const page = context.pages()[0]
      if (!page) continue
      console.error(
        await page
          .locator('#notifications')
          .innerText({ timeout: 500 })
          .catch(() => ''),
      )
    }
    throw error
  } finally {
    await browser.close()
  }
})
