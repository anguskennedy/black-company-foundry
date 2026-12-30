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
const openActors = async (page) => {
  await page.locator('#sidebar-tabs [data-tab="actors"]').first().click()
  await page.locator('.bc-enlist .bc-table-open').first().waitFor()
}
const entry = (page) => page.locator('.bc-enlist .bc-recruit').first()
const wizard = (page) => page.frameLocator('#company-generator iframe')
async function savedReview(page, nickname) {
  const f = wizard(page)
  const draft = { ...example(false, { nickname }), id: crypto.randomUUID(), finished: false }
  await f.locator('#prompt').evaluate((el, value) => {
    const w = el.ownerDocument.defaultView
    w.localStorage.setItem(w.frameElement.company.key, JSON.stringify(value))
  }, draft)
  await button(f, 'Save & close').click()
  await expect(page.locator('#company-generator')).toHaveCount(0)
}

await rehearsal(async (world) => {
  const { login, browser, errors } = await clients(world)
  try {
    const gm = await login('Gamemaster')
    await gm.evaluate(async (id) => {
      if (game.world.id !== id || !id.startsWith('test-') || game.actors.size)
        throw Error('Expected an empty disposable world')
      const config = foundry.utils.deepClone(game.settings.get('core', 'permissions'))
      const role = CONST.USER_ROLES.PLAYER
      config.ACTOR_CREATE = [...new Set([...(config.ACTOR_CREATE || [3, 4]), role])]
      await game.settings.set('core', 'permissions', config)
      for (const name of ['Sparrow', 'Rook', 'Finch'])
        await foundry.documents.User.create({ name, role })
    }, world.world)
    await gm.context().close()
    for (const [player, nickname] of [
      ['Sparrow', 'Falcon'],
      ['Rook', 'Hare'],
      ['Finch', 'Snipe'],
    ]) {
      const p = await login(player)
      await p.waitForFunction(() => !game.users.activeGM)
      assert.deepEqual(
        await p.evaluate(() => [
          game.user.role,
          game.user.can('ACTOR_CREATE'),
          !!game.user.character,
        ]),
        [1, true, false],
      )
      await openActors(p)
      await clearGraphicsWarning(p)
      await expect(entry(p)).toHaveText('Enlist a soldier')
      await entry(p).click()
      const f = wizard(p)
      await expect(f.locator('#prompt h1')).toContainText(/Family background/i)
      await savedReview(p, nickname)
      await expect(entry(p)).toHaveText('Resume enlistment')
      await entry(p).click()
      await expect(f.locator('.review h1')).toHaveText(nickname)
      await expect(f.locator('.review')).not.toContainText('A GM needs to be online')
      const header = p.locator('.directory-header').filter({ has: p.locator('.bc-recruit') })
      await expect(header).toHaveCount(1)
      await expect(header.locator('[data-action="createEntry"]')).toHaveCount(0)
      const id = await p.evaluate(() => {
        if (
          game.user.getFlag('black-company', 'requestRecruit') ||
          game.actors.some((a) => a.isOwner)
        )
          throw Error('Unexpected blank recruit')
        return game.user.id
      })
      await expect(button(f, 'Join the Company')).toBeEnabled()
      await button(f, 'Join the Company').evaluate((b) => {
        b.click()
        b.click()
      })
      await p.waitForFunction(
        ([id, n]) =>
          game.user.character?.id === id &&
          game.user.character.name === n &&
          game.user.character.isOwner &&
          game.user.character.system.enlistment?.soldierId,
        [id, nickname],
      )
      await expect(entry(p)).toHaveCount(0)
      await p.locator('.bc-skill button').filter({ hasText: 'Melee' }).first().click()
      await button(p.locator('dialog.bc-roll'), 'Roll d100').click()
      await p.waitForFunction(
        (id) => game.messages.some((m) => m.speaker.actor === id && m.content.includes('bc-chat')),
        id,
      )
      console.log(player, 'joined, personal sheet opened, Melee rolled without GM', nickname)
      await p.reload()
      await p.waitForFunction(() => globalThis.game?.ready, undefined, { timeout: 60000 })
      assert.deepEqual(
        await p.evaluate(() => [
          game.user.character?.name,
          !!game.users.activeGM,
          game.actors.filter((a) => a.isOwner).length,
        ]),
        [nickname, false, 1],
      )
      await openActors(p)
      await expect(entry(p)).toHaveCount(0)
      assert.equal(
        await p.evaluate(async () => {
          const extra = await foundry.documents.Actor.create(
            { name: 'Extra', type: 'npc' },
            { renderSheet: false },
          )
          return !!extra || !game.user.getFlag('black-company', 'firstEnlisted')
        }),
        false,
      )
      await p.context().close()
    }
    const after = await login('Gamemaster')
    await after.waitForFunction(
      () => game.settings.get('black-company', 'issuedRecruits').length === 3,
    )
    assert.deepEqual(
      await after.evaluate(() => [
        game.actors.size,
        game.actors.every(
          (a) => game.users.filter((u) => !u.isGM && a.testUserPermission(u, 'OWNER')).length === 1,
        ),
      ]),
      [3, true],
    )
    assert.deepEqual(errors, [])
    console.log('PASS: 3 owned Actors, 3 separate players, no duplicate on GM return.')
  } catch (e) {
    console.error(errors)
    for (const c of browser.contexts()) {
      const page = c.pages()[0]
      if (!page) continue
      console.error(
        await page
          .locator('#notifications')
          .innerText({ timeout: 500 })
          .catch(() => ''),
      )
      console.error(
        await wizard(page)
          .locator('.saveWarning')
          .allTextContents()
          .catch(() => ''),
      )
    }
    throw e
  } finally {
    await browser.close()
  }
})
