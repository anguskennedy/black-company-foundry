import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { runnerImport } from 'vite'
import { expect } from '@playwright/test'
import { clients, clearGraphicsWarning } from './clients.mjs'
import { rehearsal } from './local-world.mjs'

const load = async (path) => (await runnerImport(resolve(path), { configFile: false })).module
const { example } = await load('tests/fixtures.ts')
const { shared } = await load('src/enlistment.ts')
const { newSoldier } = await load('foundry/play.ts')
const soldier = newSoldier(
  shared(
    example(false, {
      weapon: 'Battleaxe',
      armour: 'Brigandine',
      feat: 52,
      flaw: 41,
      special: 'Spear',
      nickname: 'Pike',
    }),
  ),
)
const dir = 'tmp/foundry-roll/'
await mkdir(dir, { recursive: true })
const button = (root, name) => root.getByRole('button', { name, exact: true })
const modal = (page) => page.locator('dialog.bc-roll')
const sheet = (page) => page.locator('.bc-window:has(.bc-tracks)')
const attack = (page, name) => sheet(page).locator('.bc-action').filter({ hasText: name })
const shot = (root, name) => root.screenshot({ path: dir + name + '.png' })
const open = async (page) => {
  await page.locator('#sidebar-tabs [data-tab="actors"]').first().click()
  await clearGraphicsWarning(page)
  await page
    .locator('.entry-name')
    .filter({ hasText: /^Pike$/ })
    .first()
    .click()
  await expect(sheet(page)).toBeVisible()
  await expect(sheet(page).locator('.bc-tray')).toHaveCount(0)
  await expect(attack(page, 'Battleaxe')).toHaveCount(1)
}
await rehearsal(async (world) => {
  const { login, browser, contexts, errors } = await clients(world)
  try {
    const gm = await login('Gamemaster')
    await gm.evaluate(
      async ({ id, soldier }) => {
        if (game.world.id !== id || game.actors.size) throw Error('Expected an empty rehearsal')
        const player = await foundry.documents.User.create({ name: 'Scout', role: 1 })
        const actor = await foundry.documents.Actor.create(
          { name: 'Pike', type: 'soldier', system: soldier, ownership: { [player.id]: 3 } },
          { renderSheet: false },
        )
        await player.update({ character: actor.id })
      },
      { id: world.world, soldier },
    )
    await open(gm)
    const g = modal(gm)
    await attack(gm, 'Battleaxe').click()
    await expect(g).toBeVisible()
    await expect(g).toHaveAccessibleName('Battleaxe')
    await expect(button(g, 'One-handed')).toHaveAttribute('aria-pressed', 'true')
    await expect(g).not.toContainText('Heft')
    await expect(button(g, 'Normal')).toHaveCount(0)
    await expect(g.getByRole('combobox')).toHaveCount(0)
    await shot(g, 'one-hand')
    await button(g, 'Two-handed').click()
    await g.getByLabel(/Heft/).check()
    await expect(g).toContainText('Risk 1 stress on failure.')
    await expect(g).toContainText('Dying')
    await shot(g, 'heft')
    await button(g, 'One-handed').click()
    await expect(g).not.toContainText('Heft')
    await expect(g).toContainText('Maimed')
    await g.locator('summary').click()
    await g.getByRole('combobox').selectOption('1')
    await expect(button(g, 'Roll 2d100')).toBeEnabled()
    await button(g, 'Normal').click()
    await expect(button(g, 'Roll d100')).toBeEnabled()
    await g.getByRole('combobox').selectOption('-3')
    await expect(button(g, 'Take stress')).toHaveCount(0)
    await expect(g).toContainText('Keep the worse')
    await button(g, 'Cancel').click()
    await expect(g).toHaveCount(0)
    await attack(gm, 'Spear').click()
    await button(g, 'Two-handed').click()
    await button(g, 'Throw').click()
    await expect(g).toContainText('Agility')
    await expect(g).toContainText('10 yd')
    await expect(button(g, 'Two-handed')).toHaveAttribute('aria-pressed', 'true')
    await expect(g).toContainText('Maimed')
    await gm.keyboard.press('Escape')
    await expect(g).toHaveCount(0)
    await expect(sheet(gm)).toBeVisible()
    await expect(attack(gm, 'Spear')).toBeFocused()
    await sheet(gm).locator('.bc-luck').click()
    await expect(g).toHaveAccessibleName('Luck')
    await button(g, 'Cancel').click()
    assert.equal(
      await gm.evaluate(() => game.messages.filter((m) => m.content.includes('bc-chat')).length),
      0,
    )
    console.log('Grip, Heft, throw, GM-only controls, keyboard dismissal and cancellation passed')
    const player = await login('Scout')
    await open(player)
    const p = modal(player)
    await shot(sheet(player), 'sheet')
    await attack(player, 'Battleaxe').click()
    await expect(p).not.toContainText('GM override')
    await button(p, 'Two-handed').click()
    await p.getByLabel(/Heft/).check()
    await shot(p, 'player')
    await button(p, 'Roll d100').click()
    await expect(p).toHaveCount(0)
    await gm.waitForFunction(
      () => game.messages.filter((m) => m.content.includes('bc-chat')).length === 1,
    )
    const msg = await gm.evaluate(
      () => game.messages.find((m) => m.content.includes('bc-chat')).content,
    )
    assert.match(msg, /Battleaxe \(2H\)/)
    assert.match(msg, /Heft/)
    const skill = (name) => sheet(player).locator('.bc-skill button').filter({ hasText: name })
    await skill('Stealth').click()
    await expect(p).toContainText('Snag')
    await expect(button(p, 'Roll 2d100')).toBeEnabled()
    await button(p, 'Take stress').click()
    await expect(button(p, 'Roll d100')).toBeEnabled()
    await shot(p, 'snag')
    await button(p, 'Cancel').click()
    await skill('Melee').click()
    await expect(p).toHaveAccessibleName('Melee')
    await expect(p).not.toContainText('Heft')
    await expect(button(p, 'Normal')).toHaveCount(0)
    await button(p, 'Roll d100').click()
    await gm.waitForFunction(
      () => game.messages.filter((m) => m.content.includes('bc-chat')).length === 2,
    )
    await attack(player, 'Dodge').click()
    await expect(p).toHaveAccessibleName('Dodge')
    await button(p, 'Cancel').click()
    await gm.evaluate(async () => {
      await game.actors.getName('Pike').update({ 'system.damage': 4, 'system.unconscious': true })
    })
    await expect(attack(player, 'Stay alive')).toBeVisible()
    await attack(player, 'Battleaxe').click()
    await expect(button(p, 'Roll d100')).toBeDisabled()
    await button(p, 'Cancel').click()
    await button(sheet(player), 'Wounds').click()
    await button(sheet(player), 'Stay alive').click()
    await expect(button(p, 'Roll d100')).toBeEnabled()
    await button(p, 'Cancel').click()
    await expect(button(sheet(player), 'Wounds')).toHaveAttribute('aria-pressed', 'true')
    assert.deepEqual(errors, [])
    console.log('ROLL DIALOG PASSED · GM and player · ' + world.version)
  } catch (e) {
    for (const [i, ctx] of contexts.entries())
      await ctx
        .pages()[0]
        ?.screenshot({ path: dir + 'failure' + i + '.png' })
        .catch(() => {})
    console.error(errors)
    throw e
  } finally {
    await browser.close()
  }
})
