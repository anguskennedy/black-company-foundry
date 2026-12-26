import { chromium } from '@playwright/test'
import { rehearsal } from './local-world.mjs'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { runnerImport } from 'vite'
const load = async (name) =>
  (await runnerImport(resolve(name + '.ts'), { configFile: false })).module
const { newSoldier } = await load('foundry/play')
const { basic } = await load('foundry/sorcery')
const { spells } = await load('src/rules/spells')
const { shared } = await load('src/files')
const { example } = await load('tests/fixtures')
const { start } = await load('foundry/skirmish')
const { weave } = await load('foundry/weave')
const a = newSoldier(shared(example(true))),
  b = newSoldier(shared(example()))
a.worn = b.worn = false
a.shield = b.shield = false
a.enlistment.spells = structuredClone(spells)
b.conditions.Overencumbered = true
b.enlistment.feats.push({ name: 'Toughened', id: 'toughened', choices: [], effect: '' })
b.skills.agility.rating = 70
b.damage = 2
b.treated = true
await rehearsal(async ({ url, world, version }) => {
  const errors = []
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] })
  const contexts = []
  async function login(who) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } })
    contexts.push(context)
    await context.route('**/*', (route) =>
      route
        .request()
        .url()
        .startsWith(url + '/')
        ? route.continue()
        : route.abort(),
    )
    const page = await context.newPage()
    page.setDefaultTimeout(22000)
    page.setDefaultNavigationTimeout(60000)
    const tour = page.locator('.step-button[data-action="exit"]')
    await page.addLocatorHandler(tour, () => tour.click())
    page.on('pageerror', (e) => errors.push(who + ' · ' + e.message.slice(0, 160)))
    await page.goto(url + '/join')
    await page.locator('#join-username').selectOption({ label: who })
    await page.locator('form[name=join] button[type=submit]').click()
    await page.waitForURL('**/game')
    // Core can accept a join before the invitation links have finished loading.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await page.waitForFunction(() => globalThis.game?.ready, undefined, { timeout: 15000 })
        break
      } catch (e) {
        if (
          e.name !== 'TimeoutError' ||
          attempt === 2 ||
          errors.some((err) => !err.includes('[ReleaseData] validation'))
        )
          throw e
        errors.length = 0
        await page.reload()
      }
    }
    assert.deepEqual(
      await page.evaluate(() => [game.world.id, game.system.version, game.user.name]),
      [world, version, who],
    )
    console.log('Connected', who)
    return page
  }
  const magic = (page, action, id, extra = {}, choices = {}, caster = 'Flint') =>
    page.evaluate(
      async ({ action, id, extra, choices, basic, caster }) => {
        const arc = (await game.actors.getName(caster).sheet._renderHTML()).props.arcane
        const key = (name) => Object.keys(arc.r.names).find((k) => arc.r.names[k] === name)
        if (extra.target) extra.target = key(extra.target)
        if (choices.targets) choices.targets = choices.targets.map(key)
        if (choices.target) choices.target = key(choices.target)
        await arc.run({ action, id, choices: { ...basic, ...choices }, ...extra })
      },
      { action, id, extra, choices, basic, caster },
    )
  const reload = async (p) => {
    await p.reload()
    await p.waitForFunction(() => globalThis.game?.ready, undefined, { timeout: 60000 })
  }
  try {
    const gm = await login('Gamemaster')
    await gm.evaluate(
      async ({ a, b, world }) => {
        if (game.world.id !== world) throw Error('Wrong temporary world')
        if (game.combat || game.actors.size) throw Error('Expected an empty rehearsal world')
        for (const [name, system] of [
          ['Flint', a],
          ['Stitch', b],
        ]) {
          const user = await foundry.documents.User.create({ name, role: 1 })
          const data = { name, type: 'soldier', system, ownership: { default: 2, [user.id]: 3 } }
          const actor = await foundry.documents.Actor.create(data, { renderSheet: false })
          await user.update({ character: actor.id })
        }

        await foundry.documents.Actor.create(
          {
            name: 'Guard',
            type: 'npc',
            system: { profile: 'regular', notes: '' },
            ownership: { default: 2 },
          },
          { renderSheet: false },
        )
      },
      { a, b, world },
    )
    const system = (page, name = 'Flint') =>
      page.evaluate((name) => game.actors.getName(name).system.toObject(), name)
    const patch = (name, fields) =>
      gm.evaluate(
        async ({ name, fields }) => {
          await game.actors
            .getName(name)
            .update(
              Object.fromEntries(Object.entries(fields).map(([k, v]) => ['system.' + k, v])),
              { companyAction: true },
            )
        },
        { name, fields },
      )

    const ref = await gm.evaluate(() => game.actors.getName('Flint').uuid)
    const r = {
      pc: { a, b },
      npc: {},
      names: { a: 'Flint', b: 'Stitch' },
      refs: { a: ref, b: 'test' },
    }
    const act = {
      action: 'prepare',
      id: 'fire-talent',
      choices: {
        ...basic,
        target: 'a',
        targets: ['b'],
        note: 'Shape or extinguish',
        time: 2,
        ingredient: true,
        spend: { exempt: 1, duration: 1 },
        exemptions: { actors: [ref] },
      },
    }
    const prep = await weave(
      { r, f: start(r), distances: {}, combat: false },
      'a',
      act,
      async (n) => Array(n).fill(24),
    )
    const { prepared, stress, spent } = prep.changes.a
    const anchor = {
      id: 'blast-fire',
      choices: { ...basic, spend: { anchor: 1 }, trigger: 'Watch' },
      condition: 'Watch',
      activation: 'condition',
      days: 1,
      permanent: true,
      later: 0,
      power: 1,
    }
    await patch('Flint', { prepared, stress, spent, anchors: [anchor] })
    const click = (p, name) =>
      p
        .getByRole('button', { name, exact: true })
        .last()
        .evaluate((btn) => btn.click())
    const cast = magic(gm, 'release', 'fire-talent', {}, { target: 'Stitch', targets: ['Flint'] })
    await click(gm, 'Confirm area')
    await cast
    assert.equal((await system(gm)).effects.length, 0)
    assert.equal((await system(gm, 'Stitch')).effects[0].id, 'fire-talent')
    console.log('Prepared release kept paid exemption')
    await gm.evaluate(async () => {
      const { Scene } = foundry.documents
      const level = Scene.metadata.defaultLevelId
      const scene = await Scene.create(
        {
          name: 'Practice',
          active: false,
          navigation: true,
          width: 1800,
          height: 1200,
          padding: 0,
          tokenVision: false,
          grid: { type: CONST.GRID_TYPES.SQUARE, size: 60, distance: 1, units: 'yd' },
          initialLevel: level,
          levels: [{ _id: level, name: 'Field' }],
        },
        { renderSheet: false },
      )
      await scene.createEmbeddedDocuments(
        'Token',
        ['Stitch', 'Flint', 'Guard'].map((name, i) => {
          const a = game.actors.getName(name)
          return {
            name,
            actorId: a.id,
            actorLink: true,
            texture: { src: a.img },
            x: [300, 360, 720][i],
            y: 300,
            disposition: i === 2 ? -1 : 1,
            level: scene.initialLevel.id,
          }
        }),
      )
      if (!scene.active) await scene.activate()
      else await scene.view()
    })
    await gm.waitForFunction(() => canvas.ready && canvas.scene?.name === 'Practice')
    await gm.evaluate(async () => {
      await document.querySelector('.bc-enlist .bc-table-open').onclick()
      const desk = [...foundry.applications.instances.values()].find(
        (x) => x.id === 'company-table',
      )
      await (await desk._renderHTML()).props.encounter.run()
      await desk.close()
      const app = [...foundry.applications.instances.values()].find(
        (x) => x.id === 'company-orders',
      )
      const opts = (await app._renderHTML()).props
      await opts.save({
        roles: Object.fromEntries(
          opts.candidates.map((t) => [t.id, t.name === 'Guard' ? 'opposition' : 'company']),
        ),
        objective: { name: 'Test', result: '', rule: 'manual', detail: '' },
        goal: 4,
      })
    })
    const [flint, stitch] = await Promise.all([login('Flint'), login('Stitch')])
    const clients = [gm, flint, stitch]
    const board = async (cmd, who) =>
      gm.evaluate(
        async ({ cmd, who, basic }) => {
          const app = [...foundry.applications.instances.values()].find(
            (x) => x.id === 'company-skirmish',
          )
          const p = (await app._renderHTML()).props
          if (cmd === 'anchor')
            who = {
              pc: Object.keys(p.r.names).find((k) => p.r.names[k] === 'Flint'),
              cast: { action: 'skipTrigger', index: 0, id: 'blast-fire', choices: basic },
            }
          if (cmd) await p.run(cmd, who)
          return p.f
        },
        { cmd, who, basic },
      )
    const attack = () =>
      stitch.evaluate(async () => {
        const sheet = game.actors.getName('Stitch').sheet
        await sheet.test('weapon-sword', 'normal')
      })
    await assert.rejects(attack(), /permanent anchors/)
    await board('anchor')
    await stitch.waitForFunction(() =>
      game.combat?.getFlag('black-company', 'skirmish').units.some((x) => x.anchorReviews?.length),
    )
    await assert.rejects(attack(), /encounter board/)
    console.log('Round opening blocked and redirected standalone attack')
    const table = async (p) => {
      const root = p.locator('#company-table')
      if (!(await root.isVisible())) {
        const header = p.locator('.bc-window .window-header .bc-table-open:visible').last()
        if (await header.count()) await header.click()
        else {
          await p.locator('#sidebar-tabs [data-tab="actors"]').first().click()
          await p.locator('.bc-enlist .bc-table-open').first().click()
        }
      }
      await root.locator('nav').waitFor()
      return root
    }
    const capture = async (p, name) => {
      if (process.env.TABLE_SCREENSHOTS)
        await p.screenshot({ path: 'tmp/check0150/' + name + '.png' })
    }
    const chat = async (page, flag, btn, kind) => {
      await page.waitForFunction(
        ({ flag, kind }) =>
          game.messages.some((m) => {
            const request = m.getFlag('black-company', flag)
            return request && (!kind || request.step?.kind === kind)
          }),
        { flag, kind },
      )
      const root = await table(page)
      const button = root.getByRole('button', { name: btn, exact: true })
      await button.waitFor()
      await capture(page, flag + (kind || ''))
      await button.click()
    }
    const review = async (flag, button) => {
      await chat(gm, flag, 'Review spell')
      const ok = gm.getByRole('button', { name: button, exact: true }).last()
      await ok.waitFor()
      const txt = await gm.locator('dialog[open]').last().innerText()
      assert(txt.includes('Exempt') && txt.includes('Lantern'))
      await ok.evaluate((btn) => btn.click())
      await gm.waitForFunction(
        (flag) => !game.messages.some((m) => m.getFlag('black-company', flag)),
        flag,
      )
    }
    const fire = async (note) => {
      await flint.evaluate(async () => {
        await game.actors.getName('Flint').sheet.render({ force: true })
      })
      await click(flint, 'Spells')
      const links = flint.getByRole('group', { name: 'Spell shortcuts' })
      await links.getByRole('button', { name: 'Grimoire' }).click()
      const search = flint.getByRole('searchbox', { name: 'Find a spell by name or status' })
      await search.fill('fire talent')
      assert.equal(await flint.locator('.bc-leaves button').count(), 1)
      await search.clear()
      await links.getByRole('button', { name: 'Magic' }).click()
      const box = flint
        .locator('section.bc-held')
        .filter({ hasText: 'Direct Fire Talent · 1 action' })
        .last()
      await box
        .locator('label')
        .filter({ hasText: 'Fire action' })
        .locator('select')
        .selectOption({ label: note })
      await box
        .locator('label')
        .filter({ hasText: 'Target or centre' })
        .locator('select')
        .selectOption({ label: 'Stitch' })
      await box.locator('input[placeholder="Describe for the GM"]').fill('Lantern')
      assert((await box.innerText()).includes('Exempt · Flint'))
      await click(flint, 'Direct fire · GM review')
      console.log('Player sheet', note, 'with exemption')
    }
    const jumps = gm.getByRole('group', { name: 'Encounter shortcuts' })
    await jumps.getByRole('button', { name: 'Roll details' }).click()
    assert.equal(await gm.evaluate(() => document.activeElement.dataset.section), 'resolve')
    await jumps.getByRole('button', { name: 'Round' }).click()
    await capture(gm, 'board')
    await fire('Ignite')
    await review('casting', 'Request response')
    await stitch.waitForFunction(() =>
      game.messages.some((m) => m.getFlag('black-company', 'spellAsk')),
    )
    const other = await table(flint)
    await other.getByRole('button', { name: 'Quick guide' }).click()
    assert((await other.innerText()).includes('Find your soldier'))
    await capture(flint, 'guide')
    await other.getByRole('button', { name: /Requests ·/ }).click()
    assert.equal(await other.getByRole('button', { name: 'Respond' }).count(), 0)
    assert.equal(await other.getByRole('button', { name: 'Review spell' }).count(), 0)
    assert(!(await other.innerText()).includes('Take 1 stress'))
    await reload(stitch)
    await chat(stitch, 'spellAsk', 'Respond', 'pay')
    await click(stitch, 'Take 1 stress')
    await review('spellReply', 'Request response')
    assert.equal((await system(gm, 'Stitch')).stress, 0)
    await chat(stitch, 'spellAsk', 'Roll 1d100', 'roll')
    await review('spellReply', 'Apply spell')
    const st = await system(gm, 'Stitch')
    assert(st.stress === 1 || st.stress === 2)
    assert.equal((await system(gm)).damage, 0)
    assert.equal((await system(gm)).focus.id, 'fire-talent')
    console.log('Owner chose stress before roll and GM applied', st.damage, st.stress)
    await board('undo')
    assert.deepEqual(
      [
        (await system(gm, 'Stitch')).stress,
        (await system(gm, 'Stitch')).damage,
        (await system(gm, 'Stitch')).treated,
      ],
      [0, 2, true],
    )
    await Promise.all(clients.map(reload))
    for (const p of clients) {
      const f = await system(p)
      assert.equal(f.focus.id, 'fire-talent')
      assert.equal(JSON.parse(f.fireFocus).exemptions.actors[0], ref)
      assert.equal((await system(p, 'Stitch')).stress, 0)
    }
    await fire('Ignite')
    await review('casting', 'Request response')
    await chat(stitch, 'spellAsk', 'Decline spell request', 'pay')
    await chat(gm, 'spellReply', 'Review spell')
    await gm.waitForFunction(
      () =>
        !game.messages.some((m) =>
          ['spellReply', 'spellQueue', 'spellAsk'].some((k) => m.getFlag('black-company', k)),
        ),
    )
    assert.equal((await system(gm, 'Stitch')).stress, 0)
    assert.equal((await system(gm, 'Stitch')).treated, true)
    console.log('Declining clears the whole request without applying costs')
    await fire('Extinguish')
    await review('casting', 'Apply spell')
    assert.equal((await system(gm, 'Stitch')).damage, 2)
    assert.equal((await system(gm)).focus.id, 'fire-talent')
    console.log('Undo, reload, no additional cost or harm for extinguishing')
    // Two real players can submit against the same objective before either card is reviewed.
    await gm.evaluate(async (world) => {
      if (game.world.id !== world) throw Error('Wrong world')
      await game.combat.delete()
      await document.querySelector('.bc-field-button').onclick()
      const app = [...foundry.applications.instances.values()].find((x) => x.id === 'company-squad')
      await (
        await app._renderHTML()
      ).props.run({ kind: 'start', name: 'Find the crossing', goal: 4 })
      await app.close()
    }, world)
    const fieldRoll = async (p) => {
      await p.waitForFunction(
        () => !game.combat && JSON.parse(game.settings.get('black-company', 'squad')).objective,
      )
      await p.evaluate(async () => {
        await document.querySelector('.bc-field-button').onclick()
        const app = [...foundry.applications.instances.values()].find(
          (x) => x.id === 'company-squad',
        )
        const props = (await app._renderHTML()).props
        const pc = game.user.character.id
        const prev = foundry.dice.Roll.prototype.evaluate
        foundry.dice.Roll.prototype.evaluate = function (opts) {
          return prev.call(this, { ...opts, minimize: true })
        }
        try {
          await props.run({
            kind: 'roll',
            move: {
              pc,
              participants: [pc],
              skill: 'lore',
              hazard: '',
              edge: false,
              armour: false,
              pay: false,
              adjust: 0,
            },
          })
        } finally {
          foundry.dice.Roll.prototype.evaluate = prev
          await app.close()
        }
      })
    }
    await Promise.all([fieldRoll(flint), fieldRoll(stitch)])
    await gm.waitForFunction(
      () => game.messages.filter((m) => m.getFlag('black-company', 'fieldOrder')).length === 2,
    )
    await reload(gm)
    const list = await table(gm)
    const proposals = list.getByRole('button', { name: 'Review field result' })
    await proposals.nth(1).waitFor()
    await capture(gm, 'field')
    await proposals.first().dblclick()
    const benefit = gm.locator('dialog[open] select[name="benefit"]')
    await benefit.selectOption('double')
    await gm.getByRole('button', { name: 'Apply result', exact: true }).last().click()
    for (const page of clients)
      await page.waitForFunction(
        () => JSON.parse(game.settings.get('black-company', 'squad')).objective.progress === 2,
      )
    await proposals.first().waitFor({ state: 'detached' })
    assert.equal(
      await gm.evaluate(
        () => game.messages.filter((m) => m.getFlag('black-company', 'fieldOrder')).length,
      ),
      1,
    )
    const check = await gm.evaluate(
      () =>
        JSON.parse(game.settings.get('black-company', 'squad')).history.filter((x) =>
          x.includes('Double achievement'),
        ).length,
    )
    assert.equal(check, 1)
    console.log('Simultaneous field attempts, GM reconnect, double click and stale proposal passed')
    // Preserve the player's own character rights while granting and then
    // restoring access to a previously unowned reserve.
    const playerDesk = await table(flint)
    await gm.evaluate(async () => {
      const data = game.actors.getName('Stitch').system.toObject()
      data.enlistment.soldierId = crypto.randomUUID()
      data.enlistment.nickname = 'Reserve'
      await foundry.documents.Actor.create(
        { name: 'Reserve', type: 'soldier', system: data, ownership: { default: 2 } },
        { renderSheet: false },
      )
      await document.querySelector('.bc-field-button').onclick()
    })
    const handover = async (name) => {
      const requested = gm.evaluate(async (name) => {
        const app = [...foundry.applications.instances.values()].find(
          (x) => x.id === 'company-squad',
        )
        return (await app._renderHTML()).props.run({
          kind: 'handover',
          player: game.users.getName('Flint').id,
          target: game.actors.getName(name).id,
        })
      }, name)
      const confirm = gm.locator('dialog[open]').filter({ hasText: 'Squad handover' }).last()
      await confirm.waitFor()
      assert(
        (await confirm.innerText()).includes(
          name === 'Reserve' ? 'Grant Owner' : 'Restore the previous access level',
        ),
      )
      await confirm.locator('button[data-action="yes"]').click()
      await requested
      await flint.waitForFunction((name) => game.user.character?.name === name, name)
      await playerDesk.getByRole('button', { name, exact: true }).waitFor()
    }
    const beforeAccess = await gm.evaluate(() => ({ ...game.actors.getName('Reserve').ownership }))
    await handover('Reserve')
    assert(await flint.evaluate(() => game.actors.getName('Reserve').isOwner))
    await handover('Flint')
    await flint.waitForFunction(() => !game.actors.getName('Reserve').isOwner)
    assert(await flint.evaluate(() => game.actors.getName('Flint').isOwner))
    assert.deepEqual(
      await gm.evaluate(() => ({ ...game.actors.getName('Reserve').ownership })),
      beforeAccess,
    )
    console.log('Player handover, live character shortcut and return of prior permissions passed')
    assert.deepEqual(errors, [])
    console.log('LIVE PASSED · Foundry 14.371 · ' + version)
  } catch (e) {
    console.error(errors, e)
    for (const c of contexts)
      for (const p of c.pages())
        console.log(
          p.url(),
          (
            await p
              .locator('body')
              .innerText()
              .catch(() => '')
          ).slice(-360),
        )
    throw e
  } finally {
    await browser.close()
  }
})
