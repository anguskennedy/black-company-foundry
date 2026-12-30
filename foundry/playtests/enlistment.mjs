import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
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
const advance = (f) => f.getByRole('button', { name: /^(Continue|Review soldier)$/ }).click()
const shot = (page, name) => page.screenshot({ path: 'tmp/foundry-enlistment/' + name + '.png' })
async function roll(f, n, proceed = true) {
  const die = f.getByRole('button', { name: /^Roll d/ })
  const faces = Number((await die.getAttribute('aria-label')).split('d')[1])
  assert(n <= faces)
  await die.evaluate(
    (b, value) => {
      const w = b.ownerDocument.defaultView
      const random = w.Math.random
      w.Math.random = () => value
      try {
        b.click()
      } finally {
        w.Math.random = random
      }
    },
    (n - 0.5) / faces,
  )
  await expect(f.locator('.die text')).toHaveText(String(n))
  if (proceed) await advance(f)
}
async function select(f, name) {
  await f
    .locator('#prompt .options button')
    .filter({ hasText: new RegExp('^' + name) })
    .first()
    .click()
  if (name !== 'Chainmail') await advance(f)
}

// Ordinary and caster creation are exercised step by step below. For replacement
// and reserve tests, use the same saved review draft an interrupted player has.
async function savedReview(page, nickname) {
  const f = wizard(page)
  const draft = { ...example(false, { nickname }), id: crypto.randomUUID(), finished: false }
  const key = await f.locator('#prompt').evaluate((el, value) => {
    const w = el.ownerDocument.defaultView
    const host = w.frameElement.company
    if (!host.readProgress()) w.localStorage.setItem(host.key, JSON.stringify(value))
    else return host.key
  }, draft)
  await button(f, 'Save & close').click()
  await expect(page.locator('#company-generator')).toHaveCount(0)
  if (key) {
    // A paused recruit already has progress. Continue it on a second
    // device, leaving the stale browser copy intact for the resume check.
    await page.evaluate(
      async ({ key, draft }) => {
        if (!game.world.id.startsWith('test-')) throw Error('Expected a disposable world')
        const records = JSON.parse(game.settings.get('black-company', 'enlistmentProgress'))
        const previous = JSON.parse(records[key])
        records[key] = JSON.stringify({ ...draft, id: previous.id })
        await game.settings.set('black-company', 'enlistmentProgress', JSON.stringify(records))
      },
      { key, draft },
    )
  }
}

await mkdir('tmp/foundry-enlistment', { recursive: true })
await rehearsal(async (world) => {
  const { login, browser, contexts, errors } = await clients(world)
  try {
    const gm = await login('Gamemaster')
    await gm.evaluate(async (id) => {
      if (game.world.id !== id || game.actors.size) throw Error('Expected the empty test world')
      for (const name of ['Rook', 'Ash']) await foundry.documents.User.create({ name, role: 1 })
    }, world.world)
    const player = await login('Rook')
    const other = await login('Ash')
    for (const p of [gm, player, other]) {
      p.setDefaultTimeout(10000)
      await p.emulateMedia({ reducedMotion: 'reduce' })
      await openActors(p)
      await clearGraphicsWarning(p)
    }
    for (const p of [player, other]) {
      assert.equal(await p.evaluate(() => game.user.can('ACTOR_CREATE')), false)
      await expect(entry(p)).toHaveText('Enlist a soldier')
    }
    assert.equal(await gm.evaluate(() => game.actors.size), 0)
    await player
      .locator('.bc-enlist')
      .first()
      .screenshot({ path: 'tmp/foundry-enlistment/player.png' })
    await entry(gm).click()
    const panel = gm.locator('#company-muster')
    const row = (name) => panel.locator('li').filter({ hasText: name })
    await expect(panel).toBeVisible()
    await shot(gm, 'gm')
    await entry(player).evaluate((button) => {
      button.click()
      button.click()
    })
    const f = wizard(player)
    await expect(f.locator('#prompt h1')).toContainText(/Family background/i)
    await expect(player.locator('#company-generator')).toHaveCount(1)
    await expect(row('Rook')).toContainText('Recruit open')
    await expect(row('Ash')).toContainText('Can enlist')
    assert.equal(await gm.evaluate(() => game.actors.size), 1)
    await f.locator('#prompt').evaluate(() => document.fonts.ready)
    await shot(player, 'start')
    await roll(f, 25, false)
    await button(row('Rook'), 'Pause').click()
    await expect(player.locator('#company-generator')).toHaveCount(0)
    await expect(entry(player)).toHaveCount(0)
    await button(row('Rook'), 'Reopen').click()
    await expect(entry(player)).toHaveText('Resume enlistment')
    await entry(player).click()
    await expect(f.locator('.result')).toContainText('Farmer')
    await expect(button(f, 'Die result 25')).toBeDisabled()
    await advance(f)
    await other.locator('.bc-enlist .bc-table-open').first().click()
    await button(other.locator('#company-table'), 'Enlist a soldier').click()
    const second = wizard(other)
    await roll(second, 99)
    await expect(row('Ash')).toContainText('Recruit open')
    await expect(f.locator('.result')).toHaveCount(0)
    console.log(
      'First enlistment from Actors and Table, individual permissions, pause and resume passed',
    )
    for (const n of [63, 15, 7, 3, 8]) await roll(f, n)
    await button(f, 'Melee').click()
    await player.reload()
    await player.waitForFunction(() => game?.ready, undefined, { timeout: 60000 })
    await openActors(player)
    await clearGraphicsWarning(player)
    await entry(player).click()
    await expect(button(f, 'Melee')).toHaveAttribute('aria-pressed', 'true')
    for (const skill of ['Guile', 'Stealth']) await button(f, skill).click()
    await shot(player, 'skills')
    await button(f, 'Decisions').click()
    await expect(f.getByRole('dialog')).toContainText('Farmer')
    await button(f, 'Close').click()
    await advance(f)
    for (const n of [89, 18]) await roll(f, n)
    await select(f, 'No, one is enough')
    for (const n of [9, 12, 4, 8, 2]) await roll(f, n)
    await f.getByLabel('Company nickname').fill('Stitch')
    await f.getByText('Personal details & notes').click()
    await f.getByLabel('Private notes').fill('Never put this detail in the world')
    await advance(f)
    for (const option of ['Kale', 'Female']) await select(f, option)
    await roll(f, 6)
    for (const option of ['Sword', 'Shovel', 'Surgeon’s tools', 'Chainmail', 'Wear it'])
      await select(f, option)
    await roll(f, 42)
    await expect(button(f, 'Join the Company')).toBeVisible()
    await shot(player, 'review')
    await button(f, 'Join the Company').evaluate((b) => {
      b.click()
      b.click()
    })
    await expect(player.locator('#company-generator')).toHaveCount(0)
    await player.waitForFunction(() => game.user.character?.name === 'Stitch')
    await expect(entry(player)).toHaveCount(0)
    const result = await gm.evaluate(() => {
      const a = game.actors.getName('Stitch')
      return {
        source: a.toObject(),
        roster: game.actors.size,
        assigned: game.users.getName('Rook').character?.id,
        observer: a.testUserPermission(game.users.getName('Ash'), 'OBSERVER'),
        publicData: JSON.stringify([
          game.actors.map((a) => a.system.toObject()),
          game.messages.toJSON(),
          game.settings.get('black-company', 'squad'),
        ]),
      }
    })
    assert.equal(result.roster, 2)
    assert.equal(result.observer, false)
    assert.equal(result.assigned, result.source._id)
    assert.equal(result.source.system.skills.melee.rating, 70)
    assert.equal(result.source.system.worn, true)
    assert.equal(result.source.prototypeToken.actorLink, true)
    assert.doesNotMatch(
      result.publicData,
      /Kenna|Never put this detail|privateNotes|privateIdentity/,
    )
    await shot(player, 'sheet')
    await button(player.locator('.bc-window'), 'Record').click()
    await button(player.locator('.bc-window'), 'Private record').click()
    await f.getByText('Private identity').click()
    await expect(f.locator('body')).toContainText('Kenna')
    await expect(f.locator('body')).toContainText('Never put this detail')
    await button(f, 'Close record').click()
    // Restore the pre-upgrade situation of a joined Actor and only a
    // browser record. Upload it once, with the player's explicit action.
    await expect(player.locator('#company-generator')).toHaveCount(0)
    await player.evaluate(async () => {
      if (!game.world.id.startsWith('test-')) throw Error('Expected a disposable world')
      await game.user.character.unsetFlag('black-company', 'personalRecord')
    })
    await button(player.locator('.bc-window'), 'Record').click()
    await button(player.locator('.bc-window'), 'Private record').click()
    await button(f, 'Save to Foundry').click()
    await expect(f.locator('body')).toContainText('Visible on this sheet')
    await gm.waitForFunction(() =>
      game.actors
        .getName('Stitch')
        .getFlag('black-company', 'personalRecord')
        ?.text.includes('Never put this detail'),
    )
    await button(f, 'Close record').click()
    console.log('Live creation, reload, single submit, ownership, assignment and privacy passed')
    for (const n of [15, 7, 3, 8]) await roll(second, n)
    for (const skill of ['Melee', 'Guile', 'Stealth']) await button(second, skill).click()
    await advance(second)
    await second.getByRole('button', { name: /Take Sorcerer/ }).click()
    await roll(second, 18)
    await select(second, 'No, one is enough')
    await button(second, 'Inspect Dampening').click()
    await button(second, 'Learn both · 2 slots — Blast (Fire) and Dampening (Fire)').click()
    await expect(second.locator('#spell-count')).toContainText('2 of 5')
    await shot(other, 'spells')
    await button(second, 'Save & close').click()
    await expect(entry(other)).toHaveText('Resume enlistment')
    await other.locator('.bc-enlist .bc-table-open').first().click()
    await button(other.locator('#company-table'), 'Resume enlistment').click()
    await expect(second.locator('.knownSpell .spellName')).toHaveText([
      'Blast (Fire)',
      'Dampening (Fire)',
    ])
    await button(second, 'Inspect Animal Charm').click()
    await button(second, 'Learn both · 2 slots — Charm and Animal Charm').click()
    await button(second, 'Inspect Compulsion').click()
    await button(second, 'Learn Compulsion').click()
    await advance(second)
    for (const n of [9, 12, 4, 8, 2]) await roll(second, n)
    await second.getByLabel('Company nickname').fill('Flint')
    await advance(second)
    for (const option of ['Kale', 'Female']) await select(second, option)
    await roll(second, 15)
    for (const option of ['Sword', 'Shovel', 'Crossbow', 'Chainmail', 'Carry it'])
      await select(second, option)
    await roll(second, 42)
    await button(second, 'Join the Company').click()
    await other.waitForFunction(() => game.user.character?.name === 'Flint')
    const caster = await other.evaluate(() => game.user.character.system.toObject())
    assert.equal(caster.enlistment.spells.length, 5)
    assert.equal(caster.worn, false)
    console.log('Caster and linked spell resume through Table passed')
    await gm.evaluate(() => game.actors.getName('Stitch').update({ 'system.damage': 5 }))
    await button(row('Rook'), 'Allow replacement').click()
    await expect(entry(player)).toHaveText('Enlist a soldier')
    assert.equal(await player.evaluate(() => game.user.character.name), 'Stitch')
    await entry(player).click()
    await expect(f.getByRole('button', { name: 'Roll d100' })).toBeVisible()
    await savedReview(player, 'Badger')
    await expect(entry(player)).toHaveText('Resume enlistment')
    await entry(player).click()
    await button(f, 'Join the Company').click()
    await player.waitForFunction(() => game.user.character?.name === 'Badger')
    await gm.waitForFunction(() => game.users.getName('Rook').character?.name === 'Badger')
    assert.equal(await gm.evaluate(() => game.actors.getName('Stitch').system.damage), 5)
    await button(panel, 'Enlist a reserve').click()
    const reserve = wizard(gm)
    await savedReview(gm, 'Hare')
    await button(panel, 'Resume reserve').click()
    await button(reserve, 'Join the Company').click()
    await gm.waitForFunction(() => game.actors.getName('Hare')?.system.enlistment)
    assert.equal(await gm.evaluate(() => game.user.character?.name || ''), '')
    assert.equal(await gm.evaluate(() => game.actors.size), 4)
    await gm.evaluate(() => document.querySelector('.bc-field-button').onclick())
    await expect(gm.locator('#company-squad')).toContainText('2 on duty · 2 in reserve')
    console.log('Preserving the fallen soldier, player replacement and GM reserve passed')
    await gm.evaluate(async () => {
      const squad = [...foundry.applications.instances.values()].find(
        (x) => x.id === 'company-squad',
      )
      await squad.close()
      for (const name of ['Crow', 'Fox']) await foundry.documents.User.create({ name, role: 1 })
    })
    // Bring enlistment back in front of the reserve's newly opened sheet.
    await entry(gm).click()
    await button(panel, 'Open for all new players (2)').click()
    for (const name of ['Crow', 'Fox']) await expect(row(name)).toContainText('Recruit open')
    await expect(row('Rook')).toContainText('Badger')
    await expect(row('Ash')).toContainText('Flint')
    assert.equal(await gm.evaluate(() => game.actors.size), 6)
    await expect(entry(player)).toHaveCount(0)
    await expect(entry(other)).toHaveCount(0)
    console.log('Group enlistment skipped both assigned players')

    // A GM opening a player's recruit can manage it, but cannot roll it for them.
    const blankSheet = (page) => page.locator('.bc-window:has(.bc-empty)')
    await gm.evaluate(async () => {
      await game.actors.getName('Recruit · Crow').sheet.render({ force: true })
    })
    await expect(button(blankSheet(gm), 'Enlistment')).toBeVisible()
    await expect(button(blankSheet(gm), 'Create a soldier')).toHaveCount(0)
    await gm.evaluate(async () => {
      await game.actors.getName('Recruit · Crow').sheet.close()
    })

    // A manually created Soldier needs no second Actor or player grant.
    const manual = await gm.evaluate(async () => {
      const actor = await foundry.documents.Actor.create(
        {
          name: 'New recruit',
          type: 'soldier',
          ownership: { [game.users.getName('Rook').id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
        },
        { renderSheet: false },
      )
      await actor.sheet.render({ force: true })
      return actor.id
    })
    await player.waitForFunction((id) => game.actors.has(id), manual)
    await player.evaluate(async (id) => {
      await game.actors.get(id).sheet.render({ force: true })
    }, manual)
    await expect(blankSheet(player)).toContainText('Ask the GM')
    await expect(blankSheet(player).locator('.bc-empty button')).toHaveCount(0)
    const sheet = blankSheet(gm)
    await expect(button(sheet, 'Create a soldier')).toBeVisible()
    await expect(button(sheet, 'Import soldier')).toHaveCount(0)
    await sheet.screenshot({ path: 'tmp/foundry-enlistment/blank.png' })
    await button(sheet, 'Create a soldier').click()
    await expect(reserve.locator('#prompt h1')).toContainText(/Family background/i)
    await roll(reserve, 25, false)
    await button(reserve, 'Save & close').click()
    await button(sheet, 'Resume enlistment').click()
    await expect(reserve.locator('.result')).toContainText('Farmer')
    await savedReview(gm, 'Sparrow')
    await button(sheet, 'Resume enlistment').click()
    await button(reserve, 'Join the Company').click()
    await gm.waitForFunction((id) => game.actors.get(id)?.system.enlistment, manual)
    await expect(sheet).toHaveCount(0)
    assert.deepEqual(
      await gm.evaluate((id) => {
        const actor = game.actors.get(id)
        return [
          actor.name,
          game.actors.size,
          !!actor.getFlag('black-company', 'recruit'),
          game.users.getName('Rook').character.name,
          game.users.getName('Ash').character.name,
          game.actors.getName('Stitch').system.damage,
        ]
      }, manual),
      ['Sparrow', 7, false, 'Badger', 'Flint', 5],
    )
    console.log('GM sheet creation, draft resume, same Actor and protected player recruits passed')
    assert.deepEqual(errors, [])
    console.log('ENLISTMENT PASSED · Foundry 14.371 · ' + world.version)
  } catch (e) {
    console.error(errors)
    for (const [i, context] of contexts.entries()) {
      const page = context.pages()[0]
      if (!page) continue
      await shot(page, 'failure-' + i).catch(() => {})
      console.log(
        i,
        await page
          .locator('#notifications')
          .innerText({ timeout: 500 })
          .catch(() => ''),
      )
      for (const frame of page.frames().slice(1))
        console.log(
          (
            await frame
              .locator('body')
              .innerText({ timeout: 500 })
              .catch(() => '')
          ).slice(0, 450),
        )
    }
    throw e
  } finally {
    await browser.close()
  }
})
