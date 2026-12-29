import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { clients, clearGraphicsWarning } from './clients.mjs'
import { rehearsal } from './local-world.mjs'

const setting = 'black-company.demonstrationContent'
const directory = (page) => page.locator('.bc-enlist').first()
const button = (root, name) => root.getByRole('button', { name, exact: true })
const shortcuts = (root) =>
  root.getByRole('button', { name: /^(Add Stitch|Add Flint|Set up Cinder Ford|Open Cinder Ford)$/ })
async function openActors(page) {
  await page.locator('#sidebar-tabs [data-tab="actors"]').first().click()
  await clearGraphicsWarning(page)
  await expect(button(directory(page), 'Table & guide')).toBeVisible()
}

async function toggle(gm, enabled) {
  await gm.evaluate(async () => {
    await game.settings.sheet.render({ force: true })
  })
  const settings = gm.locator('#settings-config')
  await settings.locator('button[data-tab="system"]').click()
  const checkbox = settings.locator('input[name="' + setting + '"]')
  await expect(checkbox).toHaveAccessibleName('Enable demonstration content')
  await expect(checkbox).toBeChecked({ checked: !enabled })
  await checkbox.setChecked(enabled)
  await settings.locator('button[type="submit"]').click()
  await expect(settings).toBeHidden()
  await expect
    .poll(() => gm.evaluate(() => game.settings.get('black-company', 'demonstrationContent')))
    .toBe(enabled)
}

await rehearsal(async (world) => {
  const { login, browser, errors } = await clients(world)
  try {
    const gm = await login('Gamemaster')
    await gm.evaluate(async (id) => {
      if (game.world.id !== id || game.actors.size || game.combats.size)
        throw Error('Expected an empty test world')
      await foundry.documents.User.create({ name: 'Scout', role: 1 })
    }, world.world)
    const player = await login('Scout')
    for (const page of [gm, player]) {
      await openActors(page)
      await expect(button(directory(page), 'Import soldier')).toHaveCount(0)
      await expect(shortcuts(directory(page))).toHaveCount(0)
    }
    const actions = directory(gm)
    await expect(button(actions, 'Enlistment')).toBeVisible()
    await expect(button(actions, 'New encounter')).toHaveCount(0)
    await gm.evaluate(async () => {
      const blank = await foundry.documents.Actor.create(
        { name: 'Empty', type: 'soldier' },
        { renderSheet: false },
      )
      await blank.sheet.render({ force: true })
    })
    const sheet = gm.locator('.bc-window:has(.bc-empty)')
    await expect(button(sheet, 'Create a soldier')).toBeVisible()
    await expect(button(sheet, 'Import soldier')).toHaveCount(0)
    await expect(shortcuts(sheet)).toHaveCount(0)

    await toggle(gm, true)
    await expect(shortcuts(actions)).toHaveCount(3)
    await expect(shortcuts(sheet)).toHaveCount(2)
    await expect(button(actions, 'Import soldier')).toHaveCount(0)
    await expect(button(sheet, 'Import soldier')).toHaveCount(0)
    await expect(button(sheet, 'Create a soldier')).toBeVisible()
    await player.waitForFunction(() => game.settings.get('black-company', 'demonstrationContent'))
    await expect(shortcuts(directory(player))).toHaveCount(0)
    await player.evaluate(async () => {
      await game.settings.sheet.render({ force: true })
    })
    await expect(player.locator('#settings-config')).toBeVisible()
    await expect(player.locator('#settings-config input[name="' + setting + '"]')).toHaveCount(0)
    await player.evaluate(async () => {
      await game.settings.sheet.close()
    })
    // Core may add its welcome scene asynchronously after first login.
    assert.deepEqual(
      await gm.evaluate(() => [
        game.actors.size,
        game.scenes.filter((scene) => scene.id !== 'NUEDEFAULTSCENE0').length,
        game.combats.size,
      ]),
      [1, 0, 0],
    )
    await toggle(gm, false)
    await expect(shortcuts(sheet)).toHaveCount(0)
    await expect(button(sheet, 'Create a soldier')).toBeVisible()
    await expect(shortcuts(actions)).toHaveCount(0)
    await toggle(gm, true)
    await button(sheet, 'Add Stitch').click()
    await gm.waitForFunction(() => game.actors.getName('Stitch')?.system.enlistment)
    await gm.reload()
    await gm.waitForFunction(() => globalThis.game?.ready, undefined, { timeout: 60000 })
    await openActors(gm)
    await expect(shortcuts(actions)).toHaveCount(3)
    await button(actions, 'Set up Cinder Ford').click()
    await gm.waitForFunction(() => game.combat?.round === 1 && canvas.ready)
    await expect(button(actions, 'Open Cinder Ford')).toBeVisible()
    await player.waitForFunction(() => game.combat?.round === 1 && canvas.ready)
    await expect(shortcuts(directory(player))).toHaveCount(0)

    const snapshot = () =>
      gm.evaluate(() => ({
        soldiers: game.actors
          .filter((a) => a.type === 'soldier')
          .map((a) => a.name)
          .sort(),
        actors: game.actors.contents.map((a) => a.id).sort(),
        scene: game.combat.scene.id,
        combat: game.combat.id,
        tokens: game.combat.scene.tokens.size,
      }))
    const before = await snapshot()
    assert.deepEqual(before.soldiers, ['Flint', 'Stitch'])
    assert.equal(before.tokens, 7)
    await toggle(gm, false)
    await expect(shortcuts(actions)).toHaveCount(0)
    await expect(actions.getByText(/Open encounter/)).toHaveCount(0)
    await gm.locator('#company-skirmish [data-action="close"]').first().click()
    await gm.locator('#sidebar-tabs [data-tab="combat"]').first().click()
    await expect(button(gm, 'Open encounter · Round 1')).toBeVisible()
    assert.deepEqual(await snapshot(), before)
    assert.deepEqual(errors, [])
    console.log(
      'DEMONSTRATION PASSED · GM opt-in, player view, blank sheets, saved encounter · ' +
        world.version,
    )
  } catch (error) {
    console.error(errors)
    for (const context of browser.contexts()) {
      const page = context.pages()[0]
      console.error(
        await page
          ?.locator('#notifications')
          .innerText({ timeout: 500 })
          .catch(() => ''),
      )
    }
    throw error
  } finally {
    await browser.close()
  }
})
