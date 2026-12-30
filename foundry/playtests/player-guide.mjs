import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { clients, clearGraphicsWarning } from './clients.mjs'
import { rehearsal } from './local-world.mjs'

const exported = await readFile('output/foundry/Soldiers-Guide.json', 'utf8')
const { name, pages } = JSON.parse(exported)
const dir = 'tmp/foundry-journal/'
await mkdir(dir, { recursive: true })

async function ready(gm) {
  await gm.waitForFunction(
    () => globalThis.game?.ready && game.settings.get('black-company', 'playerGuideId'),
    undefined,
    { timeout: 30000 },
  )
  return gm.evaluate(() => game.settings.get('black-company', 'playerGuideId'))
}

await rehearsal(async (world) => {
  const { login, browser, contexts, errors } = await clients(world)
  try {
    const gm = await login('Gamemaster')
    const id = await ready(gm)
    assert.deepEqual(
      await gm.evaluate(() => [
        game.journal.contents.map((entry) => [entry.id, entry.name]),
        game.actors.size,
        game.settings.get('black-company', 'demonstrationContent'),
      ]),
      [[[id, name]], 0, false],
    )
    await expect(gm.locator('.journal-sheet.journal-entry')).toHaveCount(0)
    await gm.evaluate(async () => {
      await foundry.documents.User.create({ name: 'Scout', role: 1 })
    })
    console.log('Fresh world has one guide without opening a sheet or enabling examples')
    const player = await login('Scout')
    await player.locator('#sidebar-tabs [data-tab="journal"]').first().click()
    await clearGraphicsWarning(player)
    const info = await player.evaluate((id) => {
      const book = game.journal.get(id)
      return [book?.isOwner, book?.permission, book?.pages.contents.map((p) => p.name)]
    }, id)
    assert.deepEqual(info, [false, 2, pages.map((p) => p.name)])
    await player
      .locator('[data-entry-id="' + id + '"] .entry-name')
      .first()
      .click()
    const sheet = player.locator('.journal-sheet.journal-entry')
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('.toc [data-page-id]')).toHaveCount(pages.length)
    const contents = sheet.locator('.journal-entry-pages')
    await expect(contents).toContainText('Enlist a soldier')
    await contents
      .locator('img')
      .first()
      .evaluate((img) => img.decode())
    await sheet.screenshot({ path: dir + 'cover.png' })
    await contents.getByText('Your first roll', { exact: true }).click()
    await expect(contents.getByText(/A 42 succeeds/)).toBeInViewport()
    const links = new Set()
    for (const p of pages) {
      const target = sheet.locator('.toc [data-page-id="' + p._id + '"]')
      await target.click()
      const body = contents.locator('[data-page-id="' + p._id + '"]').first()
      await expect(body).toBeInViewport()
      if (p === pages[6]) await expect(body).toContainText('Additional Edges/Snags')
      if (p === pages[7]) await expect(body).toContainText('GM reviews attacks with manual Edges')
      await expect(body).not.toContainText('@UUID')
      await expect(body.locator('.broken')).toHaveCount(0)
      for (const t of await body.locator('a.content-link').allTextContents()) links.add(t.trim())
      const overflow = await body.evaluate((e) => e.scrollWidth - e.clientWidth)
      assert(overflow < 3, 'Page overflow on ' + p.name)
      if ([1, 5, 6, 7].includes(pages.indexOf(p)))
        await sheet.screenshot({ path: dir + p._id + '.png' })
    }
    console.log('Working links', [...links])
    assert.equal(links.size, 8)
    await sheet.locator('[data-action="close"]').first().click()
    await expect(sheet).toHaveCount(0)
    await player.locator('#sidebar-tabs [data-tab="actors"]').first().click()
    await player.locator('.bc-enlist .bc-table-open').first().click()
    const desk = player.locator('#company-table')
    await desk.getByRole('button', { name: 'Quick guide' }).click()
    const shortcut = desk.locator('.bc-table-guide > button')
    await expect(shortcut).toHaveText(name)
    await desk.screenshot({ path: dir + 'shortcut.png' })
    await shortcut.click()
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('.toc [data-page-id]')).toHaveCount(pages.length)
    await sheet.locator('[data-action="close"]').first().click()
    // No new entry, permission escalation or stale shortcut after a GM edit.
    await gm.evaluate(async (id) => {
      await game.journal.get(id).update({ name: 'Our field manual' })
    }, id)
    await expect(shortcut).toHaveText('Our field manual')
    await gm.evaluate(async (id) => {
      await game.journal.get(id).update({ 'ownership.default': 0 })
    }, id)
    await expect(shortcut).toHaveCount(0)
    await gm.reload()
    assert.equal(await ready(gm), id)
    assert.deepEqual(
      await gm.evaluate(() =>
        game.journal.contents.map((b) => [b.id, b.name, b.ownership.default]),
      ),
      [[id, 'Our field manual', 0]],
    )
    await gm.evaluate(async (id) => {
      await game.journal.get(id).delete()
    }, id)
    await gm.reload()
    assert.equal(await ready(gm), id)
    assert.equal(await gm.evaluate(() => game.journal.size), 0)
    console.log('Reconnection respected renaming, restricted access and removal')

    // Recreate a pre-upgrade world with the original manual import, a GM edit
    // and an unrelated private journal. Only the setup marker is reset.
    const legacy = await gm.evaluate(async (exported) => {
      const Journal = foundry.documents.JournalEntry
      const book = await Journal.create({ name: 'Earlier guide' }, { renderSheet: false })
      await book.importFromJSON(exported)
      await book.update({ 'ownership.default': 2 })
      await book.pages.contents[0].update({ name: 'Start here, recruits' })
      await book.pages.contents[4].update({
        'text.content':
          '<p>Keep this tip. If your sheet is waiting for a GM, keep the draft. A GM needs to connect once to create the sheet.</p><p>Use the same game address, account, device and browser profile.</p>',
      })
      await book.pages.contents[5].update({
        'text.content':
          '<p>Our house rule.</p><p>Choose a skill or action, then roll from the strip at the bottom.</p>',
      })
      await book.pages.contents[6].update({
        'text.content':
          '<p>Ask the Captain. Read the selected action at the bottom. Check the circumstances that apply. Edges and Snags cancel in pairs.</p>',
      })
      await book.pages.contents[7].update({
        'text.content':
          '<p>Keep this note. Click a weapon on your sheet to open the encounter board.</p>',
      })
      const other = await Journal.create(
        { name: 'GM notes', ownership: { default: 0 } },
        { renderSheet: false },
      )
      await game.settings.set('black-company', 'playerGuideId', '')
      return { book: book.id, other: other.id }
    }, exported)
    assert.notEqual(legacy.book, id)
    await gm.reload()
    assert.equal(await ready(gm), legacy.book)
    await gm.waitForFunction(
      (id) => game.journal.get(id).pages.contents[5].text.content.includes('preview the roll'),
      legacy.book,
    )
    assert.match(
      await gm.evaluate((id) => game.journal.get(id).pages.contents[4].text.content, legacy.book),
      /Keep this tip.*first soldier immediately.*any device with the same account/,
    )
    assert.match(
      await gm.evaluate((id) => game.journal.get(id).pages.contents[6].text.content, legacy.book),
      /Ask the Captain.*Additional Edges\/Snags/,
    )
    assert.match(
      await gm.evaluate((id) => game.journal.get(id).pages.contents[7].text.content, legacy.book),
      /Keep this note.*choose a visible opponent/,
    )
    assert.match(
      await gm.evaluate((id) => game.journal.get(id).pages.contents[5].text.content, legacy.book),
      /Our house rule\./,
    )
    assert.deepEqual(
      await gm.evaluate(
        ({ book, other }) => [
          game.journal.size,
          game.journal.get(book).pages.contents[0].name,
          game.journal.get(book).ownership.default,
          game.journal.get(other).ownership.default,
        ],
        legacy,
      ),
      [2, 'Start here, recruits', 2, 0],
    )
    await expect(shortcut).toHaveText(name)
    await shortcut.click()
    await expect(sheet).toContainText('Start here, recruits')
    console.log('Existing guide linked in place with edits and private journal preserved')
    assert.deepEqual(errors, [])
    console.log(
      'GUIDE PASSED · world setup, upgrades, shortcut and player access · ' + world.version,
    )
  } catch (e) {
    for (const [i, ctx] of contexts.entries()) {
      const page = ctx.pages()[0]
      await page?.screenshot({ path: dir + 'failure-' + i + '.png' }).catch(() => {})
    }
    console.error(errors)
    throw e
  } finally {
    await browser.close()
  }
})
