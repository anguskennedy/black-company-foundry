import { squadWrite, checkRuling } from './approach.mjs'
import { createElement } from 'react'
import { inCombat, reactWindow } from './encounter.mjs'
import { card } from './campaign-actions.mjs'
import { allocate, decision, played, sessionDone } from './session'
import { able, diceCount, grade } from './play'
import { settlement, transaction, moneyPlan, moneyTests, moneyRoll, units } from './stores'
import { testRoll, values, postRoll, reviewedDice } from './rolls.mjs'
import { newBook, objective, progress, record, approach, planAttempt, attempt } from './field'
import { SquadSheet } from './squad-sheet'

const id = 'black-company'
const { Hooks } = foundry.helpers
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const error = (e) =>
  ui.notifications.error(foundry.utils.escapeHTML(e.message || 'Check the squad.'))
const book = () => JSON.parse(game.settings.get(id, 'squad'))
const intel = () => (game.user.isGM ? (game.settings.get(id, 'intel') ?? '') : '')
const confirm = (title, content) =>
  foundry.applications.api.DialogV2.confirm({ window: { title }, content })
const owner = () => CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER
let windowApp,
  working = false

// The public record deliberately holds no character snapshots, private notes or dice requests.
function read() {
  const party = {}
  for (const a of game.actors.contents) {
    if (a.type !== 'soldier' || !a.system.enlistment || a.isToken) continue
    if (!game.user.isGM && !a.testUserPermission(game.user, 'OBSERVER')) continue
    party[a.id] = {
      name: a.name,
      s: a.system.toObject(),
      owned: game.user.isGM || a.isOwner,
      combat: inCombat(a),
    }
  }
  const players = game.users.contents
    .filter((u) => !u.isGM)
    .map((u) => ({ id: u.id, name: u.name, actor: u.character?.id ?? '' }))
  return {
    party,
    players,
    book: book(),
    canReverse: !!(game.user.isGM && book().lastDeal && lastDeal()?.number === book().lastDeal),
    intel: intel(),
    gm: game.user.isGM,
    preferred: game.user.character?.id,
    user: game.user.id,
  }
}
function check(before, keys = []) {
  const now = read()
  if (
    !same(before.book, now.book) ||
    !same(before.players, now.players) ||
    before.gm !== now.gm ||
    keys.some((k) => !now.party[k] || !same(before.party[k], now.party[k]))
  )
    throw Error('The squad changed. Check the current record and try again.')
}
function gm() {
  if (!game.user.isGM) throw Error('Only the GM can change the squad record.')
}
function store(before, next) {
  return squadWrite(() => saveRecord(before, next))
}
async function saveRecord(before, next) {
  gm()
  if (!same(book(), before.book) || next.revision !== before.book.revision + 1)
    throw Error('The squad record changed.')
  await game.settings.set(id, 'squad', JSON.stringify(next))
  if (!same(book(), next)) throw Error('Could not save the squad record.')
}
const data = (patch) =>
  Object.fromEntries(Object.entries(patch).map(([k, v]) => ['system.' + k, v]))
// Revert only values written by this operation if the shared record cannot be saved.
function apply(before, next, patches = {}, participants = []) {
  return squadWrite(() => applyChanges(before, next, patches, participants))
}
async function applyChanges(before, next, patches, participants) {
  gm()
  check(before, [...participants, ...Object.keys(patches)])
  const rows = Object.entries(patches).filter(([, p]) => Object.keys(p).length)
  const value = (key, k) => foundry.utils.getProperty(game.actors.get(key).system.toObject(), k)
  try {
    if (rows.length)
      await foundry.documents.Actor.updateDocuments(
        rows.map(([key, p]) => ({ _id: key, ...data(p) })),
      )
    for (const [key, p] of rows)
      for (const [k, v] of Object.entries(p))
        if (!same(value(key, k), v)) throw Error('The soldier did not update.')
    await saveRecord(before, next)
  } catch (e) {
    const undo = []
    for (const [key, p] of rows) {
      const patch = {}
      for (const [k, v] of Object.entries(p)) {
        const old = foundry.utils.getProperty(before.party[key].s, k)
        if (!same(old, v) && same(value(key, k), v)) patch[k] = old
      }
      if (Object.keys(patch).length) undo.push({ _id: key, ...data(patch) })
    }
    if (undo.length) await foundry.documents.Actor.updateDocuments(undo)
    throw e
  }
}

async function handover(before, player, target) {
  gm()
  const user = game.users.get(player)
  const previous = user?.character
  const actor = target ? game.actors.get(target) : null
  if (
    !user ||
    user.isGM ||
    (!actor && !previous) ||
    previous?.id === target ||
    (previous && !before.party[previous.id])
  )
    throw Error('Choose a player and a different Company soldier.')
  if (
    target &&
    (!before.party[target] ||
      !actor ||
      !able(before.party[target].s) ||
      before.players.some((p) => p.actor === target))
  )
    throw Error('Choose an available, unassigned soldier.')
  const { book: b } = before
  const grants = (b.grants ?? []).filter((x) => x.player !== player)
  // A user may also switch characters through Foundry's own player configuration.
  // Keep track of the sheet we granted, even if it is no longer their current one.
  const oldGrant = b.grants?.find((x) => x.player === player)
  const granted = oldGrant && game.actors.get(oldGrant.actor)
  const managed = granted?.ownership[player] === owner()
  const restore = managed && granted !== actor
  if (managed && granted === actor) grants.push(oldGrant)
  const grant = actor && !actor.testUserPermission(user, 'OWNER')
  const prior = actor?.ownership[player] ?? null
  const text =
    user.name + ' · ' + (previous?.name ?? 'Unassigned') + ' → ' + (actor?.name ?? 'Unassigned')
  const notes = [
    grant ? 'Grant Owner access to ' + actor.name + '.' : '',
    restore ? 'Restore the previous access level for ' + granted.name + '.' : '',
    'Existing sheets, tokens and other owners stay in place.',
  ].filter(Boolean)
  if (!(await confirm('Change player character?', card('Squad handover', text, notes))))
    return false
  check(before, [previous?.id, target].filter(Boolean))
  if (
    (actor?.ownership[player] ?? null) !== prior ||
    (restore && granted.ownership[player] !== owner())
  )
    throw Error('Ownership changed. Check the sheets.')
  const access = async (a, n) => {
    const patch = n === null ? { ['ownership.-=' + player]: null } : { ['ownership.' + player]: n }
    if (!(await a.update(patch)) || (a.ownership[player] ?? null) !== n)
      throw Error('Could not change ownership.')
  }
  const assign = async (a) => {
    if (!(await user.update({ character: a?.id ?? null })) || user.character?.id !== a?.id)
      throw Error('Could not assign the character.')
  }
  try {
    if (grant) {
      await access(actor, owner())
      grants.push({ player, actor: target, before: prior })
    }
    await assign(actor)
    if (restore) await access(granted, oldGrant.before)
    await store(
      before,
      record(b, text, {
        played: played(b.played, player, previous?.id, target),
        duty: b.duty.filter((k) => k !== previous?.id && k !== target),
        grants,
      }),
    )
  } catch (e) {
    if (restore && (granted.ownership[player] ?? null) === oldGrant.before)
      await access(granted, owner())
    if (user.character?.id === actor?.id) await assign(previous)
    if (grant && actor.ownership[player] === owner()) await access(actor, prior)
    throw e
  }
}
function stamp(m) {
  return m.participants.map((k) => game.actors.get(k)?._stats?.modifiedTime ?? 0)
}
const previewCard = (result) => card('Squad · field test', result.summary, result.lines)
async function roll(before, m) {
  const { party, book: b } = before
  if (!party[m.pc]?.owned) throw Error('Choose a soldier you control.')
  if (!['public', 'ic'].includes(game.settings.get('core', 'messageMode')))
    throw Error('Choose Public in Chat to roll for the squad.')
  if (m.adjust) checkRuling(m.adjust)
  const { test, mode, covered } = planAttempt(b, party, m)
  check(before, m.participants)
  const { roll, dice, first } = covered
    ? { roll: [], dice: [] }
    : await testRoll(party[m.pc].s, test, mode, 'public')
  const result = attempt(b, party, m, dice, first)
  check(before, m.participants)
  const message = {
    content: previewCard(result),
    speaker: foundry.documents.ChatMessage.getSpeaker({ actor: game.actors.get(m.pc) }),
  }
  if (!game.user.isGM || result.pending) {
    message.flags = {
      [id]: { fieldOrder: { m, revision: b.revision, times: stamp(m), summary: message.content } },
    }
    message.content = card('Awaiting GM · field test', result.summary, result.lines)
  }
  const posted = await postRoll(roll, message, 'public')
  if (!posted) throw Error('Field roll missing. Nothing applied.')
  // The card keeps the original dice if the GM closes the choice.
  if (game.user.isGM && result.pending) return review(posted)
  if (game.user.isGM)
    await apply(before, result.book, covered ? {} : { [m.pc]: result.patch }, m.participants)
  else ui.notifications.info('Field roll sent for GM review.')
}
async function review(message) {
  gm()
  const before = read()
  const { party, book: b } = before
  const request = message.getFlag(id, 'fieldOrder')
  if (
    !request ||
    !message.author ||
    message.blind ||
    message.whisper.length ||
    request.revision !== b.revision
  )
    throw Error('This field roll has expired.')
  const { m, times } = request
  if (m.adjust) checkRuling(m.adjust, !!message.author.isGM)
  const { mode, covered } = planAttempt(b, party, m)
  if (
    !game.actors.get(m.pc)?.testUserPermission(message.author, 'OWNER') ||
    m.participants.some(
      (k) => !game.actors.get(k)?.testUserPermission(message.author, 'OBSERVER'),
    ) ||
    !same(times, stamp(m)) ||
    !(covered ? [0] : [1, 2]).includes(message.rolls.length) ||
    message.rolls.some((r) => r.formula !== diceCount(mode) + 'd100')
  )
    throw Error('The soldiers or the roll changed.')
  const dice = values(message.rolls.at(-1)),
    first = message.rolls.length === 2 ? values(message.rolls[0]) : undefined
  let result = attempt(b, party, m, dice, first)
  const preview = previewCard(result)
  if (request.summary !== preview) throw Error('The proposed field result changed.')
  if (result.pending) {
    const benefit = await foundry.applications.api.DialogV2.prompt({
      window: { title: 'Critical field success · GM' },
      content:
        preview +
        '<label>Benefit<select name="benefit" required><option value="">Choose…</option><option value="double">Double achievement · up to 2 successes</option><option value="quick">Half the time · 1 success</option><option value="story">Greater narrative achievement · 1 success</option></select></label><label>Narrative result (public)<input name="story" maxlength="160"></label>',
      ok: {
        label: 'Apply result',
        callback: (_event, button) => ({
          kind: button.form.elements.benefit.value,
          detail: button.form.elements.story.value,
        }),
      },
      rejectClose: false,
    })
    if (!benefit) return
    result = attempt(b, party, m, dice, first, benefit)
  } else if (!(await confirm('Apply this field result?', preview))) return
  const content = previewCard(result)
  check(before, m.participants)
  if (!game.actors.get(m.pc)?.testUserPermission(message.author, 'OWNER'))
    throw Error('Check ownership.')
  await apply(before, result.book, covered ? {} : { [m.pc]: result.patch }, m.participants)
  await message.update({ content, ['flags.' + id + '.-=fieldOrder']: null })
}
const lastDeal = () => JSON.parse(game.settings.get(id, 'storeUndo') || 'null')
function fieldsAt(party, patches) {
  return Object.fromEntries(
    Object.entries(patches).map(([k, patch]) => [
      k,
      Object.fromEntries(
        Object.keys(patch).map((field) => [field, foundry.utils.getProperty(party[k].s, field)]),
      ),
    ]),
  )
}
async function reverseDeal(before) {
  gm()
  const receipt = lastDeal()
  const { book: b, party } = before
  if (
    !receipt ||
    b.lastDeal !== receipt.number ||
    !same(fieldsAt(party, receipt.after), receipt.after)
  )
    throw Error('The last transaction or affected soldier changed.')
  if (receipt.finds && !same(receipt.finds.after, b.finds))
    throw Error('New provisions have been found.')
  if (receipt.carry && receipt.number !== b.carryRevision)
    throw Error('A later test changed the approach.')
  if (
    !(await confirm(
      'Reverse transaction?',
      card('Restore the previous quantities and balances', receipt.line, []),
    ))
  )
    return false
  const { lastDeal: _, ...rest } = b
  const next = record(rest, 'Reversed · ' + receipt.line, {
    ...(receipt.finds ? { finds: receipt.finds.before } : {}),
    ...(receipt.carry ? { carry: receipt.carry, carryRevision: b.revision + 1 } : {}),
  })
  await apply(before, next, receipt.before)
}
async function settleDeal(before, m, outcome, message) {
  gm()
  const { book: b, party } = before
  const fractional = settlement(m, outcome)
  let agreed
  if (fractional !== undefined) {
    const value = await foundry.applications.api.DialogV2.prompt({
      window: { title: 'Confirm payment in coins' },
      content:
        '<p>The calculated amount is ' +
        fractional +
        ' cp. Agree actual payment at the table.</p><label>Paid in cp <input required type="number" min="0" step="1" name="actual"/></label>',
      ok: { label: 'Preview', callback: (_e, button) => button.form.elements.actual.valueAsNumber },
      rejectClose: false,
    })
    if (value === null || value === undefined || value === false) return false
    agreed = value
  }
  const result = transaction(b, party, m, outcome, agreed)
  const content = card('Stores and money', result.line, result.lines)
  if (!(await confirm('Apply this transaction?', content))) return false
  // Wallets and other prior values stay in this GM's private setting, outside the Annals.
  const receipt = {
    number: result.book.revision,
    line: result.line,
    before: fieldsAt(party, result.patches),
    after: result.patches,
    finds: m.action === 'feed' ? { before: b.finds, after: result.book.finds } : undefined,
    carry: (outcome && b.carry) || 0,
  }
  const previous = game.settings.get(id, 'storeUndo')
  check(before, result.keys)
  if (message && !game.actors.get(m.pc)?.testUserPermission(message.author, 'OWNER'))
    throw Error('Check ownership.')
  try {
    await game.settings.set(id, 'storeUndo', JSON.stringify(receipt))
    await apply(before, result.book, result.patches, result.keys)
  } catch (e) {
    if (lastDeal()?.number === receipt.number) await game.settings.set(id, 'storeUndo', previous)
    throw e
  }
  if (message)
    await message.update({
      content: card('Money test', result.line, outcome.lines),
      ['flags.' + id + '.-=moneyOrder']: null,
    })
}
function rollCard(before, m, outcome) {
  const { party } = before
  return card(
    party[m.pc].name + ' · ' + moneyPlan(before.book, party, m).test.name,
    m.action === 'savings'
      ? 'Six months · period ' + m.period
      : (m.action === 'gamble' ? 'Stake' : 'Sale · ' + m.qty + ' ×') +
          ' ' +
          m.amount +
          ' ' +
          units[m.currency ?? 0],
    [
      ...outcome.lines,
      ...(outcome.faces ? ['1d' + outcome.faces + ' · ' + outcome.extra] : []),
      'Awaiting GM review.',
    ],
  )
}
async function deal(before, order) {
  const m = order.move,
    { book: b, party } = before
  if (!moneyTests.includes(m.action)) return settleDeal(before, m)
  const { s, test, mode } = moneyPlan(b, party, m)
  if (before.gm) {
    // At a physical table the GM can enter the dice rolled by a player.
    const { dice, first, extra } = order.table ?? {}
    if (!Array.isArray(dice)) throw Error('Enter the player’s dice.')
    const result = moneyRoll(b, party, m, dice, first)
    return settleDeal(before, m, { ...result, extra })
  }
  if (!party[m.pc]?.owned) throw Error('Choose a soldier you control.')
  if (!['public', 'ic'].includes(game.settings.get('core', 'messageMode')))
    throw Error('Choose Public in Chat.')
  const { roll, dice, first } = await testRoll(s, test, mode, 'public')
  const result = moneyRoll(b, party, m, dice, first)
  const rolls = [roll].flat()
  if (result.faces) {
    const extra = await new foundry.dice.Roll('1d' + result.faces).evaluate({
      allowInteractive: true,
    })
    rolls.push(extra)
    result.extra = values(extra)[0]
  }
  check(before, [m.pc])
  const summary = rollCard(before, m, result)
  const ask = {
    m,
    revision: b.revision,
    summary,
    stamp: game.actors.get(m.pc)._stats?.modifiedTime ?? 0,
    retried: !!first,
  }
  if (
    !(await postRoll(rolls, { content: summary, flags: { [id]: { moneyOrder: ask } } }, 'public'))
  )
    throw Error('No roll posted.')
}
async function reviewMoney(message) {
  gm()
  const before = read()
  const ask = message.getFlag(id, 'moneyOrder')
  const owner = () =>
    message.author && game.actors.get(ask.m.pc)?.testUserPermission(message.author, 'OWNER')
  if (
    !ask ||
    message.blind ||
    message.whisper.length ||
    !owner() ||
    before.book.revision !== ask.revision ||
    (game.actors.get(ask.m.pc)._stats?.modifiedTime ?? 0) !== ask.stamp
  )
    throw Error('Money test expired or ownership changed.')
  const { m } = ask
  const { mode } = moneyPlan(before.book, before.party, m)
  const n = ask.retried ? 2 : 1
  const { dice, first } = reviewedDice({ rolls: message.rolls.slice(0, n) }, mode)
  const result = moneyRoll(before.book, before.party, m, dice, first)
  if (message.rolls.length !== n + Number(!!result.faces)) throw Error('Check the money dice.')
  if (result.faces) {
    const extra = message.rolls[n]
    if (extra.formula !== '1d' + result.faces || values(extra).length !== 1)
      throw Error('Check the savings die.')
    result.extra = values(extra)[0]
  }
  if (rollCard(before, m, result) !== ask.summary) throw Error('Check the terms and dice.')
  return settleDeal(before, m, result, message)
}
async function sessionAction(before, order, message) {
  const { book: b, party, players } = before
  if (order.kind === 'closeSession') {
    gm()
    if (!b.session || !sessionDone(b, party)) throw Error('Finish the current session first.')
    if (
      !(await confirm(
        'Close session?',
        card(
          'Session ' + b.session.number,
          'Finish this sitting and prepare for the next one.',
          [],
        ),
      ))
    )
      return false
    const { session, ...rest } = b
    return store(before, record(rest, 'Session ' + session.number + ' closed.'))
  }
  if (order.kind === 'awards') gm()
  else if (
    order.kind !== 'marks' ||
    (message ? message.author?.id !== order.player : !before.gm && game.user.id !== order.player)
  )
    throw Error('Choose only your own marks.')
  const result =
    order.kind === 'awards'
      ? decision(b, party, players, order)
      : allocate(b, party, order, !before.gm)
  const content = card(
    order.kind === 'marks' ? 'Player choices' : 'End of session',
    result.line,
    [],
  )
  if (!before.gm) {
    if (!(await confirm('Send these choices to the GM?', content))) return false
    if (!(await postRoll(null, { content, flags: { [id]: { awardRequest: order } } }, 'public')))
      throw Error('Could not send choices.')
    return
  }
  if (
    !(await confirm(
      order.kind === 'marks' ? 'Record these choices?' : 'Record the squad decision?',
      content,
    ))
  )
    return false
  await apply(before, result.book, result.patches)
  if (message) await message.update({ content, ['flags.' + id + '.-=awardRequest']: null })
}
async function act(before, order) {
  const { party, book: b } = before
  check(before)
  if (order.kind === 'deal') return deal(before, order)
  if (order.kind === 'reverseDeal') return reverseDeal(before)
  if (['awards', 'marks', 'closeSession'].includes(order.kind)) return sessionAction(before, order)
  if (order.kind === 'roll') return roll(before, order.move)
  if (order.kind === 'luck') {
    if (!['public', 'ic'].includes(game.settings.get('core', 'messageMode')))
      throw Error('Select Public in Chat first.')
    const d = await new foundry.dice.Roll('1d100').evaluate({ allowInteractive: true })
    const n = values(d)[0]
    const outcome = ['Critical failure', 'Failure', 'Success', 'Critical success'][grade(n, 50)]
    return postRoll(
      d,
      { content: card('Squad support · Luck 50%', outcome + ' · ' + n, []) },
      'public',
    )
  }
  gm()
  if (order.kind === 'intel') {
    if (intel() !== before.intel || order.text.length > 8000)
      throw Error('Check the private notes before saving.')
    return game.settings.set(id, 'intel', order.text)
  }
  if (order.kind === 'handover') return handover(before, order.player, order.target)
  if (order.kind === 'duty') {
    const k = order.pc
    check(before, [k])
    if (before.players.some((p) => p.actor === k))
      throw Error('Use handover for an assigned soldier.')
    const duty = b.duty.includes(k) ? b.duty.filter((x) => x !== k) : [...b.duty, k]
    return store(
      before,
      record(b, party[k].name + (duty.includes(k) ? ' · On duty' : ' · Reserve'), { duty }),
    )
  }
  if (order.kind === 'used' && b.carry) {
    const label = b.carry > 0 ? 'Edge' : 'Snag'
    if (
      !(await confirm(
        'Record ' + label + ' as used?',
        card('Previous approach', label + ' used outside Foundry', [
          'The next skill test will no longer include it.',
        ]),
      ))
    )
      return false
    return store(
      before,
      record(b, label + ' used outside Foundry.', { carry: 0, carryRevision: b.revision + 1 }),
    )
  }
  if (order.kind === 'start') return store(before, objective(b, order.name, order.goal))
  if (order.kind === 'approach') return store(before, approach(b, order.skill, order.how))
  if (order.kind === 'progress') {
    const next = progress(b, order.change)
    if (
      order.change === 'abandon' &&
      !(await confirm(
        'Abandon objective?',
        card('Squad objective', b.objective.name, [
          'Keep the attempt history and close this objective.',
        ]),
      ))
    )
      return false
    return store(before, next)
  }
  if (order.kind === 'note' && order.text.trim() && order.text.length <= 600)
    return store(before, record(b, order.text.trim()))
  throw Error('Check the squad action.')
}
function refresh() {
  if (windowApp?.rendered && !working) windowApp.render().catch(error)
}
async function run(job) {
  if (working) throw Error('Finish the current squad action first.')
  working = true
  try {
    return await job()
  } finally {
    working = false
    refresh()
  }
}
class Squad extends reactWindow(foundry.applications.api.ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'company-squad',
    classes: ['bc-window'],
    tag: 'div',
    position: { width: 855, height: 720 },
    window: { title: 'Squad and field play', resizable: true, icon: 'fa-solid fa-people-group' },
  }
  async _renderHTML() {
    const before = read()
    return createElement(SquadSheet, {
      ...before,
      run: (o) => run(() => act(before, o)),
      error,
      open: async (k) => {
        const a = game.actors.get(k)
        if (a?.testUserPermission(game.user, 'OBSERVER')) return a.sheet.render({ force: true })
        throw Error('Check access to that soldier.')
      },
    })
  }
}
export function squadButton(row) {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'bc-field-button'
  b.textContent = 'Squad and field play'
  b.onclick = async () => {
    try {
      if (!windowApp?.rendered) windowApp = new Squad()
      await windowApp.render({ force: true })
    } catch (e) {
      error(e)
    }
  }
  row.append(b)
}
export function registerSquad() {
  game.settings.register(id, 'squad', {
    scope: 'world',
    config: false,
    type: String,
    default: JSON.stringify(newBook()),
    onChange: () => {
      refresh()
      Hooks.callAll?.('blackCompanyApproach')
    },
  })
  game.settings.register(id, 'storeUndo', {
    scope: 'user',
    config: false,
    type: String,
    default: '',
  })
  game.settings.register(id, 'intel', {
    scope: 'user',
    config: false,
    type: String,
    default: '',
    onChange: refresh,
  })
  for (const hook of [
    'updateActor',
    'createActor',
    'deleteActor',
    'updateUser',
    'createUser',
    'deleteUser',
    'updateCombat',
    'deleteCombat',
  ])
    Hooks.on(hook, refresh)
  Hooks.on('renderChatMessageHTML', (message, html) => {
    if (!game.user.isGM) return
    if (message.getFlag(id, 'moneyOrder')) {
      const submit = document.createElement('button')
      submit.textContent = 'Review money test'
      submit.onclick = () => run(() => reviewMoney(message)).catch(error)
      html.append(submit)
      return
    }
    const choices = message.getFlag(id, 'awardRequest')
    if (choices?.kind === 'marks' && !message.blind && !message.whisper.length) {
      const submit = document.createElement('button')
      submit.textContent = 'Review player choices'
      submit.onclick = () => run(() => sessionAction(read(), choices, message)).catch(error)
      html.append(submit)
      return
    }
    if (!message.getFlag(id, 'fieldOrder')) return
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = 'Review field result'
    b.onclick = () => run(() => review(message)).catch(error)
    html.append(b)
  })
}
