import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { clients, clearGraphicsWarning } from './clients.mjs'
import { rehearsal } from './local-world.mjs'

const dir = 'tmp/foundry-equipment/'
const openItems = async (page) => {
  await page.locator('#sidebar-tabs [data-tab="items"]').first().click()
  await clearGraphicsWarning(page)
}
const catalogue = (page) => page.locator('.bc-catalogue').first()
const art = (page) =>
  page.evaluate(() => Object.fromEntries(game.items.map((item) => [item.system.key, item.img])))
const checkItem = async (page, img, name) => {
  const folder = page
    .locator('.directory-item.folder')
    .filter({
      has: page.getByText('Melee', { exact: true }),
    })
    .first()
  const row = folder.locator('.directory-item.document').filter({
    has: page.getByText(name, { exact: true }),
  })
  if (!(await row.isVisible())) await folder.locator('.folder-name').click()
  await expect(row.locator('img')).toHaveAttribute('src', img)
  await row.scrollIntoViewIfNeeded()
  await row.locator('img').evaluate((i) => i.decode())
  await folder.locator('..').screenshot({ path: dir + name + '-sidebar.png' })
  await row.locator('.entry-name').click()
  const sheet = page.locator('.bc-window:has(.bc-item)')
  await expect(sheet.locator('.bc-identity img')).toHaveAttribute('src', img)
  await sheet.locator('.bc-identity img').evaluate((i) => i.decode())
  await sheet.screenshot({ path: dir + name + '.png' })
  await sheet.locator('[data-action="close"]').first().click()
}

await mkdir(dir, { recursive: true })
await rehearsal(async (world) => {
  const { login, browser, contexts, errors } = await clients(world)
  try {
    const gm = await login('Gamemaster')
    await gm.evaluate(async (id) => {
      if (game.world.id !== id || game.items.size) throw Error('Expected an empty test world')
      await foundry.documents.User.create({ name: 'Scout', role: 1 })
    }, world.world)
    await openItems(gm)
    const preview = gm.locator('.bc-catalogue-preview')
    const dialog = gm.locator('dialog:has(.bc-catalogue-preview)')
    await catalogue(gm).click()
    await expect(preview.locator('img')).toHaveCount(63)
    const images = await preview.locator('img').evaluateAll(async (icons) => {
      await Promise.all(icons.map((icon) => icon.decode()))
      return icons.map((icon) => icon.getAttribute('src'))
    })
    assert.equal(new Set(images).size, 63)
    await dialog.screenshot({ path: dir + 'preview.png' })
    await dialog.locator('[data-action="no"]').click()
    assert.deepEqual(await art(gm), {})
    await catalogue(gm).click()
    await dialog.locator('[data-action="yes"]').click()
    await gm.waitForFunction(() => game.items.size === 63)
    const created = await art(gm)
    assert.deepEqual(new Set(Object.values(created)), new Set(images))
    await checkItem(gm, created.battleaxe, 'Battleaxe')
    console.log('Preview, cancel, creation and all 63 distinct illustrations passed')

    // Simulate two old catalogue items and one custom thumbnail already in a world.
    await gm.evaluate(async () => {
      const row = (key, img, data) => ({
        _id: game.items.find((item) => item.system.key === key).id,
        img,
        ...data,
      })
      await foundry.documents.Item.updateDocuments([
        row('battleaxe', 'icons/svg/sword.svg', { name: 'Cleaver', 'system.notes': 'Repaired' }),
        row('arrows', 'icons/svg/barrel.svg'),
        row('spear', 'icons/svg/anchor.svg'),
      ])
    })
    const expected = { ...created, spear: 'icons/svg/anchor.svg' }
    assert.deepEqual(await art(gm), expected)
    const player = await login('Scout')
    await openItems(player)
    await expect(catalogue(player)).toHaveCount(0)
    assert.deepEqual(await art(player), expected)
    await checkItem(player, created.battleaxe, 'Cleaver')
    assert.deepEqual(
      await player.evaluate(() => {
        const item = game.items.getName('Cleaver')
        return [item._source.img, item.system.notes]
      }),
      ['icons/svg/sword.svg', 'Repaired'],
    )
    await catalogue(gm).click()
    await expect(gm.getByText('All standard equipment is already listed.')).toBeVisible()
    assert.deepEqual(errors, [])
    console.log(
      'EQUIPMENT PASSED · GM and player, renamed and custom items, no rewrite · ' + world.version,
    )
  } catch (error) {
    for (const [i, context] of contexts.entries()) {
      await context
        .pages()[0]
        ?.screenshot({ path: dir + 'failure-' + i + '.png' })
        .catch(() => {})
    }
    console.error(errors)
    throw error
  } finally {
    await browser.close()
  }
})
