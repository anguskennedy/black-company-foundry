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
const soldier = newSoldier(shared(example(false, { feat: 52, special: 'Crossbow' })))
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
        const npc = await Actor.create(
          { name: 'Guard', type: 'npc', system: { profile: 'guard' } },
          { renderSheet: false },
        )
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
          ...[420, 1020].map((x) => ({
            name: 'Guard',
            actorId: npc.id,
            actorLink: false,
            texture: { src: npc.img },
            x,
            y: 300,
            disposition: -1,
            level: scene.initialLevel.id,
          })),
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
    const pop = player.locator('dialog.bc-attack')
    const target = pop.getByLabel('Target', { exact: true })
    const roll = pop.getByRole('button', { name: /Roll .*d100/ })
    const [near, far] = await player.evaluate(() =>
      canvas.scene.tokens.contents
        .filter((t) => t.name === 'Guard')
        .sort((a, b) => a.x - b.x)
        .map((t) => t.id),
    )
    const aim = (id, releaseOthers = true) =>
      player.evaluate(
        ({ id, releaseOthers }) => {
          canvas.tokens.get(id).setTarget(true, { releaseOthers })
        },
        { id, releaseOthers },
      )
    const rollOnce = async (minimize) => {
      // Use Foundry's deterministic extremes in this disposable world.
      await player.evaluate((minimize) => {
        const prev = foundry.dice.Roll.prototype.evaluate
        foundry.dice.Roll.prototype.evaluate = function (opts) {
          foundry.dice.Roll.prototype.evaluate = prev
          return prev.call(this, { ...opts, minimize, maximize: !minimize })
        }
      }, minimize)
      await roll.click()
      await expect(pop).toHaveCount(0)
    }
    await sword.click()
    await expect(board(player)).toHaveCount(0)
    await expect(target).toHaveValue('')
    await expect(roll).toBeDisabled()
    const self = await player.evaluate(
      () => canvas.scene.tokens.find((t) => t.name === 'Stitch').id,
    )
    await aim(self)
    await expect(pop).toContainText('not an available opponent')
    await expect(roll).toBeDisabled()
    await target.selectOption(far)
    await expect(pop).toContainText('Beyond fighting range')
    await expect(roll).toBeDisabled()
    assert.deepEqual(await player.evaluate(() => [...game.user.targets].map((t) => t.id)), [far])
    await aim(near, false)
    await expect(pop).toContainText('several targets')
    await expect(roll).toBeDisabled()
    await target.selectOption(near)
    await expect(roll).toBeEnabled()
    await button(pop, 'Cancel').click()
    await aim(far)
    await sword.click()
    await expect(target).toHaveValue(far)
    await expect(roll).toBeDisabled()
    await gm.evaluate(
      (id) =>
        canvas.scene.tokens
          .get(id)
          .update({ x: 480 })
          .then(() => true),
      far,
    )
    await expect(roll).toBeEnabled()
    await expect(target.locator('option:checked')).toContainText('3 yd')
    await expect(pop).toContainText('GM reviews')
    await expect(pop).toContainText('automatic halberd')
    await expect(pop).toContainText('Wounded')
    await pop.getByLabel('Tactic').selectOption('careful')
    await expect(pop.locator('.bc-roll-damage')).toContainText('Stunned')
    await pop.getByLabel('Tactic').selectOption('called')
    await expect(pop).toContainText('Called shot')
    await pop.getByLabel('Tactic').selectOption('ordinary')
    await gm.evaluate(async () => {
      await game.settings.set('black-company', 'autoApplyAttacks', true)
    })
    await player.waitForFunction(() => game.settings.get('black-company', 'autoApplyAttacks'))
    await expect(pop).toContainText('applies automatically')
    await pop.getByLabel('Additional Edges/Snags').selectOption('1')
    await expect(pop).toContainText('GM reviews')
    await expect(pop).toContainText('Added 1 Edge')
    await expect(pop.getByLabel('Risk 1 stress for Edge')).toBeChecked()
    await pop.screenshot({ path: 'tmp/foundry-combat/target.png' })
    await rollOnce(true)
    await gm.waitForFunction(() =>
      game.messages.some((m) => m.getFlag('black-company', 'proposal')),
    )
    const damage = (page) =>
      page.evaluate(
        (ids) => ids.map((id) => canvas.scene.tokens.get(id).actor.system.damage),
        [near, far],
      )
    assert.deepEqual(await damage(gm), [0, 0])
    await tab(gm, 'chat')
    await gm.getByRole('button', { name: 'Review action', exact: true }).last().click()
    await expect(gm.getByRole('dialog').filter({ hasText: 'Apply player action?' })).toContainText(
      'Added 1 Edge',
    )
    await gm.getByRole('button', { name: 'Apply result', exact: true }).last().click()
    await expect.poll(() => damage(player)).toEqual([0, 4])
    await player.waitForFunction(() =>
      game.messages.some((m) => m.content.includes('Applied to the encounter.')),
    )
    await sword.click()
    await expect(roll).toBeDisabled()
    await button(pop, 'Cancel').click()
    await tab(gm, 'combat')
    await button(header(gm), 'Open encounter · Round 1').click()
    await button(board(gm), 'Undo').click()
    await expect.poll(() => damage(player)).toEqual([0, 0])
    console.log(
      'Native targeting, multiple targets, live range, duplicate guards, manual approval and Undo passed',
    )
    await aim(near)
    await sword.click()
    await expect(pop.getByLabel('Additional Edges/Snags')).toHaveValue('0')
    await expect(pop).toContainText('applies automatically')
    await rollOnce(false)
    await player.waitForFunction(
      () =>
        game.messages.filter((m) => m.content.includes('Applied to the encounter.')).length === 2,
    )
    const harm = () => player.evaluate(() => game.user.character.system.damage)
    assert.ok((await harm()) > 0)
    assert.deepEqual(await damage(player), [0, 0])
    assert.equal(
      await gm.evaluate(
        () => game.messages.filter((m) => m.getFlag('black-company', 'proposal')).length,
      ),
      0,
    )
    await button(board(gm), 'Undo').click()
    await expect.poll(harm).toBe(0)
    const crossbow = player.locator('.bc-action').filter({ hasText: 'Crossbow' })
    await crossbow.click()
    await expect(target).toHaveValue(near)
    await expect(pop).toContainText('20 available')
    await expect(pop).toContainText('immediate enemy response')
    await expect(pop).toContainText('Reload')
    await pop.screenshot({ path: 'tmp/foundry-combat/crossbow.png' })
    await rollOnce(true)
    await player.waitForFunction(
      () =>
        game.messages.filter((m) => m.content.includes('Applied to the encounter.')).length === 3,
    )
    assert.deepEqual(await damage(player), [5, 0])
    const result = () =>
      player.evaluate(() => {
        const f = game.combat.getFlag('black-company', 'skirmish')
        return {
          spent: f.units.filter((u) => u.spent).length,
          momentum: f.momentum,
          bolts: game.user.character.system.stock.find((i) => i.id === 'bolts')?.quantity ?? 20,
        }
      })
    assert.deepEqual(await result(), { spent: 2, momentum: true, bolts: 19 })
    await button(board(gm), 'Undo').click()
    await expect.poll(result).toEqual({ spent: 0, momentum: false, bolts: 20 })
    assert.deepEqual(await damage(player), [0, 0])
    console.log('Ranged attack applied damage, Momentum, spent actions and ammunition exactly once')
    await board(gm).locator('[data-action="close"]').first().click()
    await player.locator('.bc-window:has(.bc-luck) [data-action="close"]').first().click()
    console.log('Automatic melee counterattack and Undo passed')
    for (const page of [gm, player]) {
      await button(header(page), 'Open encounter · Round 1').click()
      await expect(board(page)).toContainText('Hold the bridge')
      await expect(button(board(page), 'Edit encounter')).toHaveCount(page === gm ? 1 : 0)
    }
    assert.equal(await gm.evaluate(() => game.combats.size), 1)
    const action = board(player).getByRole('combobox', { name: 'Action', exact: true })
    await action.selectOption('task')
    await board(player).getByRole('combobox', { name: 'Skill', exact: true }).selectOption('command')
    await board(player).getByLabel('Additional Edges/Snags').selectOption('-1')
    await expect(board(player)).toContainText('Added 1 Snag')
    await board(player).getByLabel('Take 1 stress to ignore Snags').check()
    await expect(board(player).getByRole('button', { name: /Test · .*Take stress/ })).toBeEnabled()
    await action.selectOption('weapon-sword')
    await expect(board(player).getByLabel('Additional Edges/Snags')).toHaveValue('0')
    await board(gm).getByText('GM rulings', { exact: true }).click()
    await button(board(gm), 'Guard · spend').click()
    await button(board(gm), 'Guard · 2 · spend').click()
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
