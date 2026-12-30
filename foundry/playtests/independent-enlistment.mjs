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

async function viewRecord(page, allowed) {
  await clearGraphicsWarning(page)
  const sheet = page.locator('.bc-window')
  await button(sheet, 'Record').click()
  if (!allowed) {
    await expect(button(sheet, 'Private record')).toHaveCount(0)
    await expect(sheet).not.toContainText('Private-only reminder')
    await expect(sheet).not.toContainText('Kenna')
    return
  }
  await button(sheet, 'Private record').click()
  const f = wizard(page)
  await f.getByText('Private identity').click()
  await expect(f.locator('body')).toContainText('Kenna')
  await expect(f.locator('body')).toContainText('Private-only reminder')
  await button(f, 'Close record').click()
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
      let p = await login(player)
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
      let f = wizard(p)
      await expect(f.locator('#prompt h1')).toContainText(/Family background/i)
      await savedReview(p, nickname)
      await expect(entry(p)).toHaveText('Resume enlistment')
      await entry(p).click()
      await expect(f.locator('.review h1')).toHaveText(nickname)
      await expect(f.locator('.review')).not.toContainText('A GM needs to be online')
      await expect(f.locator('.draftStatus')).toHaveText('Saved in Foundry')
      if (player === 'Sparrow') {
        await f.getByText('Personal details & notes').click()
        await f.getByLabel('Public notes').fill('Keeps the muster book')
        await button(f, 'Save & close').click()
        await expect(p.locator('#company-generator')).toHaveCount(0)
        await p.context().close()
        const peer = await login('Rook')
        await openActors(peer)
        await expect(entry(peer)).toHaveText('Enlist a soldier')
        assert.equal(
          await peer.evaluate(() => game.settings.get('black-company', 'enlistmentProgress')),
          '',
        )
        await peer.context().close()
        p = await login(player)
        await p.waitForFunction(() => !game.users.activeGM)
        await openActors(p)
        await clearGraphicsWarning(p)
        assert.equal(
          await p.evaluate(() =>
            Object.keys(localStorage).some((k) => k.startsWith('black-company.enlistment.')),
          ),
          false,
        )
        await expect(entry(p)).toHaveText('Resume enlistment')
        await entry(p).click()
        f = wizard(p)
        await expect(f.locator('.review h1')).toHaveText(nickname)
        await f.getByText('Private identity').click()
        await expect(f.locator('.review')).toContainText('Kenna')
        await f.getByText('Personal details & notes').click()
        await expect(f.getByLabel('Private notes')).toHaveValue('Private-only reminder')
        await expect(f.getByLabel('Public notes')).toHaveValue('Keeps the muster book')
        console.log(
          'Older draft migrated, private details resumed by rightful player, fresh browser resumed without GM',
        )
      }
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
      await p.waitForFunction(
        () => game.settings.get('black-company', 'enlistmentProgress') === '{}',
      )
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
      if (player === 'Sparrow') {
        await p.context().close()
        p = await login(player)
        await p.evaluate(() => game.user.character.sheet.render({ force: true }).then(() => true))
        await viewRecord(p, true)
      }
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
    await after.evaluate(async () => {
      const actor = game.actors.getName('Falcon')
      await actor.update({
        ['ownership.' + game.users.getName('Rook').id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER,
      })
      await actor.sheet.render({ force: true })
    })
    await viewRecord(after, true)
    const peer = await login('Rook')
    await peer.evaluate(async () => {
      await game.actors.getName('Falcon').sheet.render({ force: true })
    })
    await viewRecord(peer, false)
    console.log('Record available to owner and GM, hidden from an observer')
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
