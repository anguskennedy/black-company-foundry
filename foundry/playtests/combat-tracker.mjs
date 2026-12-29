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
const soldier = newSoldier(shared(example(false)))
const button = (root, name) => root.getByRole('button', { name, exact: true })
const header = (page) => page.locator('.combat-tracker-header:visible').first()
const board = (page) => page.locator('#company-skirmish')
const tab = (page, name) =>
  page
    .locator('#sidebar-tabs [data-tab="' + name + '"]')
    .first()
    .click()
const shot = async (page, name) =>
  header(page).screenshot({ path: 'tmp/foundry-combat/' + name + '.png' })
async function checkTracker(page, label) {
  const h = header(page)
  await expect(h).toBeVisible()
  await expect(h.locator('.bc-encounter')).toHaveCount(label ? 1 : 0)
  await expect(h.locator('[data-action="createCombat"]')).toHaveCount(
    label === 'New encounter' ? 1 : 0,
  )
  if (label) await expect(button(h, label)).toBeEnabled()
  await expect(h.getByRole('button', { name: /Create Combat|skirmish/i })).toHaveCount(0)
  await expect(page.locator('.bc-enlist').getByText(/New encounter|Open encounter/)).toHaveCount(0)
}

await mkdir('tmp/foundry-combat', { recursive: true })
await rehearsal(async (world) => {
  const { login, browser, contexts, errors } = await clients(world)
  try {
    const gm = await login('Gamemaster')
    // Finish Foundry's first-run welcome scene before switching to the test scene.
    await tab(gm, 'actors')
    await clearGraphicsWarning(gm)
    await gm.waitForFunction(() => canvas.ready && game.scenes.active)
    await gm.evaluate(
      async ({ id, soldier }) => {
        if (game.world.id !== id || game.combats.size || game.actors.size)
          throw Error('Expected empty world')
        const { Actor, User, Scene } = foundry.documents
        const player = await User.create({ name: 'Scout', role: 1 })
        const a = await Actor.create(
          {
            name: 'Stitch',
            type: 'soldier',
            system: soldier,
            ownership: { [player.id]: 3 },
          },
          { renderSheet: false },
        )
        await player.update({ character: a.id })
        const level = Scene.metadata.defaultLevelId
        const scene = await Scene.create(
          {
            name: 'South road',
            active: false,
            navigation: true,
            width: 1800,
            height: 1200,
            tokenVision: false,
            grid: { type: CONST.GRID_TYPES.SQUARE, size: 60, distance: 1, units: 'yd' },
            initialLevel: level,
            levels: [{ _id: level, name: 'Field' }],
          },
          { renderSheet: false },
        )
        await scene.createEmbeddedDocuments('Token', [
          {
            name: 'Stitch',
            actorId: a.id,
            actorLink: true,
            texture: { src: a.img },
            x: 300,
            y: 300,
            disposition: 1,
            level: scene.initialLevel.id,
          },
        ])
        if (!scene.active) await scene.activate()
        else await scene.view()
      },
      { id: world.world, soldier },
    )
    await gm.waitForFunction(() => canvas.ready && canvas.scene?.name === 'South road')
    const player = await login('Scout')
    for (const page of [gm, player]) {
      page.setDefaultTimeout(10000)
      await clearGraphicsWarning(page)
      await tab(page, 'actors')
      await page.locator('.bc-enlist .bc-table-open').first().click()
      const desk = page.locator('#company-table')
      await expect(desk).toBeVisible()
      await expect(desk.getByRole('button', { name: /New encounter|Open encounter/ })).toHaveCount(
        0,
      )
      await desk.locator('[data-action="close"]').first().click()
      await tab(page, 'combat')
      await checkTracker(page, page === gm ? 'New encounter' : null)
    }
    await shot(gm, 'new')
    const setup = gm.locator('#company-orders')
    await button(header(gm), 'New encounter').click()
    await expect(setup).toContainText('South road')
    await button(setup, 'Cancel').click()
    await expect(setup).toHaveCount(0)
    assert.equal(await gm.evaluate(() => game.combats.size), 0)
    console.log('One GM action, no player creation and no blank combat after Cancel')

    await button(header(gm), 'New encounter').click()
    await setup.getByPlaceholder('What must the Company achieve?').fill('Hold the bridge')
    await button(header(gm), 'New encounter').click()
    await expect(setup).toHaveCount(1)
    await expect(setup.getByPlaceholder('What must the Company achieve?')).toHaveValue(
      'Hold the bridge',
    )
    await expect(setup.getByLabel('Side for Stitch')).toHaveValue('company')
    await button(setup, 'Start encounter').click()
    await expect(board(gm)).toBeVisible()
    await expect(setup).toHaveCount(0)
    for (const page of [gm, player]) {
      await checkTracker(page, 'Open encounter · Round 1')
      await shot(page, page === gm ? 'gm-round' : 'player-round')
    }
    await board(gm).locator('[data-action="close"]').first().click()
    await player.evaluate(async () => {
      await game.user.character.sheet.render({ force: true })
    })
    const sword = player.locator('.bc-action').filter({ hasText: 'Sword' })
    await expect(sword).toContainText('Attack on encounter board')
    await sword.click()
    await expect(board(player)).toContainText('Hold the bridge')
    await expect(player.locator('.bc-roll')).toHaveCount(0)
    await board(player).locator('[data-action="close"]').first().click()
    await player.locator('.bc-window:has(.bc-luck) [data-action="close"]').first().click()
    console.log('Weapon opened the board without an independent roll')
    for (const page of [gm, player]) {
      await button(header(page), 'Open encounter · Round 1').click()
      await expect(board(page)).toContainText('Hold the bridge')
      await expect(button(board(page), 'Edit encounter')).toHaveCount(page === gm ? 1 : 0)
    }
    assert.equal(await gm.evaluate(() => game.combats.size), 1)
    await board(gm).getByText('GM rulings', { exact: true }).click()
    await button(board(gm), 'Stitch · spend').click()
    await button(board(gm), 'Start round 2').click()
    for (const page of [gm, player]) await checkTracker(page, 'Open encounter · Round 2')
    console.log('GM and player opened the same encounter. Round 2 reached both trackers')
    await board(gm).locator('[data-action="close"]').first().click()
    await gm.locator('.combat-controls [data-action="endCombat"]:visible').first().click()
    await gm.locator('dialog [data-action="yes"]').last().click()
    await gm.waitForFunction(() => game.combats.size === 0)
    await expect(board(player)).toHaveCount(0)
    await checkTracker(gm, 'New encounter')
    await checkTracker(player, null)
    assert.deepEqual(errors, [])
    console.log('COMBAT TRACKER PASSED · end and reset · ' + world.version)
  } catch (error) {
    console.error(errors)
    for (const [i, context] of contexts.entries()) {
      const page = context.pages()[0]
      if (!page) continue
      console.error(
        await page
          .evaluate(() => ({
            tracker: globalThis.ui?.combat?.constructor.name,
            buttons: [...document.querySelectorAll('.combat-tracker-header button')].map((b) => [
              b.dataset.action,
              b.innerText,
            ]),
            notifications: document.querySelector('#notifications')?.innerText,
          }))
          .catch(() => 'Page unavailable'),
      )
      await page.screenshot({ path: 'tmp/foundry-combat/failure-' + i + '.png' }).catch(() => {})
    }
    throw error
  } finally {
    await browser.close()
  }
})
