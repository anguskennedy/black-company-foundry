import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { runnerImport } from 'vite'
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

const button = (root, name) => root.getByRole('button', { name, exact: true })

async function checkMoney(gm, player, sheet, originalWeight) {
  const open = button(sheet, 'Receive or spend')
  const balance = sheet.locator('.bc-kit-heading strong')
  const carried = sheet.locator('.bc-kit-heading small')
  const wallet = () => gm.evaluate(() => game.actors.getName('Pike').system.wallet)
  const dialog = player.getByRole('dialog', { name: 'Pay and expenses', exact: true })
  const amount = dialog.getByLabel('Amount')
  const currency = dialog.getByLabel('Currency')
  const confirm = dialog.locator('footer .bc-primary')
  const result = dialog.locator('[aria-live="polite"] b')
  const before = await wallet()
  await expect(balance).toHaveText('42 cp · 0 sp · 0 gp')
  await expect(sheet.getByLabel('Currency')).toHaveCount(0)
  await expect(sheet).not.toContainText('100 cp = 1 sp')
  await open.click()
  await expect(amount).toBeFocused()
  await expect(amount).toHaveValue('')
  await expect(confirm).toBeDisabled()
  for (const value of ['-2', '0', '1.5', '9999999']) {
    await amount.fill(value)
    await expect(confirm).toBeDisabled()
    await expect(dialog.getByRole('alert')).toBeVisible()
  }
  await amount.fill('43')
  await button(dialog, 'Spend').click()
  await expect(confirm).toBeDisabled()
  await expect(dialog.getByRole('alert')).toContainText('42 cp')
  await amount.fill('12')
  await expect(result).toHaveText('30 cp · 0 sp · 0 gp')
  await expect(confirm).toHaveText('Spend 12 cp')
  await dialog.screenshot({ path: dir + 'spend.png' })
  await player.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(open).toBeFocused()
  await open.click()
  await expect(amount).toHaveValue('')
  await expect(button(dialog, 'Receive')).toHaveAttribute('aria-pressed', 'true')
  await currency.selectOption('2')
  await amount.fill('3')
  await expect(result).toHaveText('42 cp · 0 sp · 3 gp')
  await button(dialog, 'Cancel').click()
  assert.deepEqual(await wallet(), before)
  await expect(balance).toHaveText('42 cp · 0 sp · 0 gp')
  await open.click()
  await expect(currency).toHaveValue('0')
  await currency.selectOption('1')
  await amount.fill('16')
  await expect(result).toHaveText('42 cp · 16 sp · 0 gp')
  await dialog.screenshot({ path: dir + 'receive.png' })
  await button(dialog, 'Receive 16 sp').click()
  await expect(dialog).toHaveCount(0)
  await expect(balance).toHaveText('42 cp · 16 sp · 0 gp')
  await expect(carried).toHaveText(originalWeight + 1 + ' lb including coins')
  await expect.poll(wallet).toEqual([42, 16, 0])
  await open.click()
  await button(dialog, 'Spend').click()
  await amount.fill('16')
  await expect(result).toHaveText('26 cp · 16 sp · 0 gp')
  await currency.selectOption('2')
  await expect(confirm).toBeDisabled()
  await expect(result).toHaveCount(0)
  await currency.selectOption('1')
  await expect(result).toHaveText('42 cp · 0 sp · 0 gp')
  await button(dialog, 'Spend 16 sp').click()
  await expect(balance).toHaveText('42 cp · 0 sp · 0 gp')
  await expect(carried).toHaveText(originalWeight + ' lb including coins')
  await expect.poll(wallet).toEqual([42, 0, 0])
  console.log('Coin previews, cancellation, invalid amounts, receive, spend and weight passed')
}

async function checkKit(gm, player) {
  const load = async (path) => (await runnerImport(resolve(path), { configFile: false })).module
  const { example } = await load('tests/fixtures.ts')
  const { shared } = await load('src/enlistment.ts')
  const { newSoldier } = await load('foundry/play.ts')
  const { weight } = await load('foundry/service.ts')
  const soldier = newSoldier(shared(example(false, { nickname: 'Pike' })))
  await gm.evaluate(async (system) => {
    const owner = game.users.getName('Scout')
    const actor = await foundry.documents.Actor.create(
      { name: 'Pike', type: 'soldier', system, ownership: { [owner.id]: 3 } },
      { renderSheet: false },
    )
    await owner.update({ character: actor.id })
  }, soldier)
  await player.locator('#sidebar-tabs [data-tab="actors"]').first().click()
  await player
    .locator('.entry-name')
    .filter({ hasText: /^Pike$/ })
    .first()
    .click()
  const sheet = player.locator('.bc-window:has(.bc-tracks)')
  const open = button(sheet, 'Add equipment')
  const dialog = player.getByRole('dialog', { name: 'Add equipment', exact: true })
  const choose = dialog.getByRole('combobox', { name: 'Equipment', exact: true })
  const add = button(dialog, 'Add to kit')
  const catalogueMode = button(dialog, 'Catalogue')
  const otherGear = button(dialog, 'Other gear and loot')
  const itemName = dialog.getByLabel('Item name')
  const quantity = dialog.getByLabel('Quantity')
  const lb = dialog.getByLabel('Unit weight (lb)')
  const stock = () => gm.evaluate(() => game.actors.getName('Pike').system.stock)
  await button(sheet, 'Kit').click()
  await expect(open).toBeEnabled()
  await expect(sheet).not.toContainText('Club')
  await expect(sheet).not.toContainText('Weapons and armour')
  await expect(sheet).not.toContainText('Other gear and loot')
  await expect(sheet.getByLabel('Item name')).toHaveCount(0)
  const original = await stock()
  await sheet.screenshot({ path: dir + 'kit.png' })
  await checkMoney(gm, player, sheet, weight(soldier))
  await open.click()
  await expect(choose).toBeFocused()
  await expect(choose).toHaveValue('')
  await expect(add).toBeDisabled()
  await dialog.screenshot({ path: dir + 'kit-empty.png' })
  await choose.selectOption('club')
  await expect(lb).toHaveValue('')
  await expect(add).toBeDisabled()
  await lb.fill('2')
  await expect(add).toBeEnabled()
  await player.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(open).toBeFocused()
  await open.click()
  await expect(choose).toHaveValue('')
  await choose.selectOption('arrows')
  await expect(lb).toHaveValue('0.1')
  await otherGear.click()
  await expect(itemName).toBeFocused()
  await expect(add).toBeDisabled()
  await itemName.fill('   ')
  await expect(add).toBeDisabled()
  await itemName.fill('Sealed orders')
  await expect(lb).toHaveValue('0')
  await expect(add).toBeEnabled()
  await button(dialog, 'Cancel').click()
  assert.deepEqual(await stock(), original)
  await open.click()
  await expect(catalogueMode).toHaveAttribute('aria-pressed', 'true')
  await expect(choose).toHaveValue('')
  await otherGear.click()
  await expect(itemName).toHaveValue('')
  await catalogueMode.click()
  await choose.selectOption('battleaxe')
  await expect(lb).toHaveValue('3')
  await dialog.getByLabel('Quantity').fill('1.5')
  await expect(add).toBeDisabled()
  await dialog.getByLabel('Quantity').fill('2')
  const after = +(weight(soldier) + 6).toFixed(2)
  await expect(dialog).toContainText(weight(soldier) + ' lb → ' + after + ' lb')
  await dialog.locator('img').evaluate((img) => img.decode())
  await dialog.screenshot({ path: dir + 'kit-add.png' })
  await add.click()
  await expect(dialog).toHaveCount(0)
  await expect(sheet.getByLabel('Quantity of Battleaxe')).toHaveValue('2')
  await expect(sheet).toContainText(after + ' lb including coins')
  await expect
    .poll(async () => (await stock()).find((x) => x.id === 'battleaxe'))
    .toMatchObject({ quantity: 2, lb: 3 })
  assert.equal(
    (await stock()).some((x) => x.id === 'club' || x.id === 'arrows'),
    false,
  )
  console.log('Empty catalogue, cancellation, agreed weights and player additions passed')

  await open.click()
  await choose.selectOption('arrows')
  await quantity.fill('12')
  await otherGear.click()
  await expect(choose).toHaveCount(0)
  await expect(quantity).toHaveValue('1')
  await itemName.fill(' battleaxe ')
  await expect(dialog.getByRole('alert')).toContainText('Adjust the existing item')
  await expect(add).toBeDisabled()
  await itemName.fill('Salvaged axes')
  await quantity.fill('2')
  await lb.fill('-1')
  await expect(add).toBeDisabled()
  await lb.fill('2')
  await catalogueMode.click()
  await expect(choose).toHaveValue('arrows')
  await expect(quantity).toHaveValue('12')
  await expect(lb).toHaveValue('0.1')
  await otherGear.click()
  await expect(itemName).toHaveValue('Salvaged axes')
  await expect(quantity).toHaveValue('2')
  await expect(lb).toHaveValue('2')
  const withLoot = +(after + 4).toFixed(2)
  await expect(dialog).toContainText(after + ' lb → ' + withLoot + ' lb')
  await dialog.screenshot({ path: dir + 'kit-loot.png' })
  await add.click()
  await expect(sheet.getByLabel('Quantity of Salvaged axes')).toHaveValue('2')
  await expect(sheet).toContainText(withLoot + ' lb including coins')
  await expect
    .poll(async () => (await stock()).find((x) => x.name === 'Salvaged axes'))
    .toMatchObject({ quantity: 2, lb: 2 })
  assert.equal(
    (await stock()).some((x) => x.id === 'arrows' || x.name === 'Sealed orders'),
    false,
  )
  console.log('Custom gear, draft switching, duplicate names and carried weight passed')
  const carried = await sheet.locator('.bc-kit-heading small').textContent()
  await open.click()
  await choose.selectOption('battleaxe')
  await dialog
    .getByRole('combobox', { name: 'Source' })
    .selectOption({ label: 'Salvaged axes × 2' })
  await expect(lb).toHaveCount(0)
  await otherGear.click()
  await expect(itemName).toHaveValue('')
  await expect(add).toBeDisabled()
  await expect(button(dialog, 'Convert stack')).toHaveCount(0)
  await catalogueMode.click()
  await button(dialog, 'Convert stack').click()
  await expect(sheet.getByLabel('Quantity of Battleaxe')).toHaveValue('4')
  await expect(sheet.getByLabel('Quantity of Salvaged axes')).toHaveCount(0)
  await expect(sheet.locator('.bc-kit-heading small')).toHaveText(carried)
  await expect
    .poll(async () => (await stock()).find((x) => x.id === 'battleaxe'))
    .toMatchObject({ quantity: 4, lb: 2.5 })
  console.log('Loose gear conversion and merged stack weight passed')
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
    await checkKit(gm, player)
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
