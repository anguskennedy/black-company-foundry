import { createElement } from 'react'
import { reactWindow } from './encounter.mjs'
import { squadWrite } from './approach.mjs'
import { newSoldier, readSoldier } from './play'
import { recruitKey, checkRecruit } from './recruit'
import { RecruitSheet, RecruitmentPanel } from './recruitment-panel'

const system = 'black-company'
const { Hooks } = foundry.helpers
const notify = (e) =>
  ui.notifications.error(foundry.utils.escapeHTML(e.message || 'Check enlistment.'))
const blank = (a) => a?.type === 'soldier' && !a.isToken && !a.pack && !a.system.enlistment
const permit = (a) => a?.getFlag?.(system, 'recruit')
// A GM can fill a blank Soldier from Create Actor without taking over a player's recruit.
const manualRecruit = (a) => game.user.isGM && blank(a) && a.isOwner && !permit(a)
const slot = (user) => game.actors.contents.find((a) => blank(a) && permit(a)?.user === user.id)
const assigned = (user) => (user.isGM ? '' : user.character?.id || '')
const issued = () => game.settings.get(system, 'issuedRecruits')
const hasSoldier = (user) =>
  !!assigned(user) ||
  !!user.getFlag(system, 'firstEnlisted') ||
  game.actors.contents.some(
    (a) => a.type === 'soldier' && a.system.enlistment && a.testUserPermission(user, 'OWNER'),
  )
const firstAvailable = (user) =>
  !user.isGM && !issued().includes(user.id) && !slot(user) && !hasSoldier(user)
const canEnlist = (user) => user.can('ACTOR_CREATE') && firstAvailable(user)

// The player can start before a GM connects. The first sheet keeps the same
// draft key when it arrives. Older recruits and replacements keep Actor keys.
const firstSheet = (a) => a?.getFlag?.(system, 'firstFor') === game.user.id
const key = (actor) =>
  recruitKey(game.world.id, game.user.id, !actor || firstSheet(actor) ? 'first' : actor.id)

// Foundry selects the current player's setting in this world. This gives
// in-game separation, not encryption against someone inspecting client data.
const progress = () => JSON.parse(game.settings.get(system, 'enlistmentProgress') || '{}')
const readProgress = (id) => progress()[id] ?? ''
function checkProgress(id, expected) {
  if (readProgress(id) !== expected)
    throw Error('This recruit changed elsewhere. Close and reopen to see the latest decisions.')
}
async function writeProgress(id, expected, next) {
  checkProgress(id, expected)
  if (next === expected) return
  const records = progress()
  if (next) records[id] = next
  else delete records[id]
  await game.settings.set(system, 'enlistmentProgress', JSON.stringify(records))
  checkProgress(id, next)
}
// Keep the original player's record out of observer and borrowed sheets.
// For a GM-built reserve, ownership determines who can see the record.
function canReadRecord(actor) {
  if (!actor?.system.enlistment || actor.isToken || !actor.isOwner || !actor.getFlag) return false
  const record = actor.getFlag(system, 'personalRecord')
  return game.user.isGM || !record?.player || record.player === game.user.id
}
function personalRecord(actor) {
  return canReadRecord(actor) ? actor.getFlag(system, 'personalRecord')?.text || '' : ''
}
const saved = (a) => {
  if (!game.world?.id) return false
  try {
    if (a?.system.enlistment ? personalRecord(a) : readProgress(key(a))) return true
    const local = localStorage.getItem(key(a))
    return (
      !!local && (!a?.system.enlistment || JSON.parse(local).id === a.system.enlistment.soldierId)
    )
  } catch {
    return false
  }
}
let manager, generator
const joining = new Set()

// The active GM serialises automatic and manual grants. A request on a User
// carries no Actor data, target ID or permission level.
let queue = Promise.resolve()
function enqueue(work) {
  const task = queue.then(work)
  queue = task.catch(() => {})
  return task
}

function syncFirstRecruits() {
  if (!game.ready || !game.user.isActiveGM) return
  enqueue(async () => {
    const previous = issued()
    const roster = new Set(previous)
    for (const user of game.users.contents) {
      if (!game.user.isActiveGM) return
      if (user.isGM || roster.has(user.id)) continue
      // Include pre-upgrade soldiers and paused recruits. Clearing an
      // assignment or deleting an Actor never authorises a replacement.
      if (slot(user) || hasSoldier(user)) roster.add(user.id)
      else if (
        user.role &&
        !user.can('ACTOR_CREATE') &&
        Number.isSafeInteger(user.getFlag(system, 'requestRecruit'))
      ) {
        await grant(user)
        roster.add(user.id)
      }
    }
    if (game.user.isActiveGM && roster.size !== previous.length)
      await game.settings.set(system, 'issuedRecruits', [...roster])
  }).catch(notify)
}

Hooks.once('init', () => {
  game.settings.register(system, 'enlistmentProgress', {
    scope: 'user',
    config: false,
    type: String,
    default: '',
  })
  game.settings.register(system, 'issuedRecruits', {
    scope: 'world',
    config: false,
    type: Array,
    default: [],
    onChange: () => {
      if (!game.ready) return
      ui.actors?.render()
      if (manager?.rendered) manager.render().catch(notify)
      Hooks.callAll('blackCompanyRecruitClosed')
    },
  })
})
for (const event of ['ready', 'userConnected', 'createUser', 'updateUser', 'createActor'])
  Hooks.on(event, syncFirstRecruits)
Hooks.on('updateActor', (_actor, changes) => {
  if (changes.ownership || changes.system?.enlistment) syncFirstRecruits()
})

export function soldierData(soldier) {
  const img = 'systems/black-company/' + (soldier.spells.length ? 'sorcerer.svg' : 'mark.svg')
  return {
    name: soldier.nickname,
    type: 'soldier',
    system: newSoldier(soldier),
    img,
    prototypeToken: {
      actorLink: true,
      name: soldier.nickname,
      texture: { src: img },
    },
  }
}

// A first sheet uses the same document ID whether prepared by the GM or
// created at Join. Concurrent submissions cannot insert a second first sheet.
function createSheet(user, data, first) {
  return foundry.documents.Actor.create(
    {
      ...data,
      ...(first ? { _id: user.id } : {}),
      ownership: {
        default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE,
        [user.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER,
      },
      flags: {
        [system]: {
          ...data.flags?.[system],
          ...(first ? { firstFor: user.id } : {}),
        },
      },
    },
    { keepId: first, renderSheet: false },
  )
}

// Guide ordinary players through enlistment even when the role has Foundry's
// broader Create Actors permission. This is a client-side UI guard only.
Hooks.on('preCreateActor', (actor) => {
  const user = game.user
  if (user.role !== CONST.USER_ROLES.PLAYER) return
  if (
    joining.has(user.id) &&
    actor.type === 'soldier' &&
    firstSheet(actor) &&
    actor.system.enlistment &&
    canEnlist(user)
  )
    return
  ui.notifications.warn(
    firstAvailable(user)
      ? 'Choose Actors → Enlist a soldier to create your soldier.'
      : 'Ask the GM to open a replacement in Enlistment.',
  )
  return false
})

async function grant(user, pause = false) {
  const actor = slot(user)
  const prior = permit(actor)
  if (pause && (!actor || prior.paused)) throw Error('This recruit is no longer open.')
  if (actor && !pause && !prior.paused) return actor
  const recruit = { user: user.id, paused: pause, previous: assigned(user) }
  const level = pause ? CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE : CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER
  if (actor) {
    const result = await actor.update({
      ['flags.' + system + '.recruit']: recruit,
      ['ownership.' + user.id]: level,
    })
    if (!result || permit(actor)?.paused !== pause) throw Error('Enlistment could not be changed.')
    return actor
  }
  const created = await createSheet(
    user,
    {
      name: user.isGM ? 'New reserve' : 'Recruit · ' + user.name,
      type: 'soldier',
      img: 'systems/black-company/mark.svg',
      flags: { [system]: { recruit } },
    },
    firstAvailable(user),
  )
  if (!created) throw Error('Could not create a recruit.')
  return created
}

async function manage(ids, action, snapshot) {
  const reserve = action === 'reserve'
  const recruit = await squadWrite(async () => {
    if (reserve) return grant(game.user)
    for (const player of ids) {
      const user = game.users.get(player)
      const before = snapshot.find((r) => r.id === player)
      if (
        !user ||
        user.isGM ||
        !before ||
        before.assigned !== assigned(user) ||
        before.slot !== slot(user)?.id
      )
        throw Error('The roster changed. Check this player again.')
      await grant(user, action === 'pause')
    }
  })
  if (reserve) await openGenerator(recruit)
}

class Muster extends reactWindow(foundry.applications.api.ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'company-muster',
    tag: 'div',
    classes: ['bc-window'],
    position: { width: 550, height: 560 },
    window: {
      title: 'Company enlistment',
      resizable: true,
      icon: 'fa-solid fa-feather',
    },
  }
  async _renderHTML() {
    if (!game.user.isGM) throw Error('Only the GM can manage enlistment.')
    const rows = game.users.contents
      .filter((u) => !u.isGM)
      .map((user) => {
        const a = slot(user)
        return {
          id: user.id,
          name: user.name,
          assigned: assigned(user),
          slot: a?.id,
          current: user.character?.name,
          replacement: !a && !firstAvailable(user),
          state: !a ? 'closed' : permit(a).paused ? 'paused' : 'open',
        }
      })
    const reserve = slot(game.user)
    return createElement(RecruitmentPanel, {
      rows,
      reserve: reserve && saved(reserve) ? 'Resume reserve' : 'Enlist a reserve',
      run: (ids, action) => enqueue(() => manage(ids, action, rows)),
    })
  }
}

function check(actor) {
  if (
    !actor ||
    game.actors.get(actor.id) !== actor ||
    actor.isToken ||
    actor.pack ||
    actor.type !== 'soldier'
  )
    throw Error('This recruit is no longer in this world.')
  if (manualRecruit(actor)) return
  checkRecruit(
    permit(actor),
    game.user.id,
    actor.isOwner,
    !!actor.system.enlistment,
    assigned(game.user),
    actor.id,
  )
}

function needsHandover(user) {
  const book = JSON.parse(game.settings.get(system, 'squad') || '{}')
  return !user.isGM && !!book.grants?.some((grant) => grant.player === user.id)
}

async function join(app, text, expected) {
  let actor = app.actor
  const user = game.user
  const id = actor?.id ?? user.id
  if (generator !== app || !app.rendered || joining.has(id))
    throw Error('Check your open recruit before finishing.')
  if (actor) check(actor)
  else if (!canEnlist(user))
    throw Error('Your enlistment has changed. Reopen Actors to check your sheet.')
  const soldier = readSoldier(text)
  const draftKey = key(actor)
  checkProgress(draftKey, expected)
  if (!expected || JSON.parse(expected).id !== soldier.soldierId)
    throw Error('Check your draft before joining.')
  if (game.actors.contents.some((a) => a.system.enlistment?.soldierId === soldier.soldierId))
    throw Error('This soldier has already joined the Company.')
  const previous = assigned(user)
  joining.add(id)
  try {
    const data = soldierData(soldier)
    // Save the private record atomically with the Actor. Keep it separate
    // from the validated soldier data used by the squad, chat and exports.
    const record = { player: user.isGM ? '' : user.id, text: expected }
    if (actor) data['flags.' + system + '.personalRecord'] = record
    else data.flags = { [system]: { personalRecord: record } }
    if (actor) {
      if (permit(actor)) data['flags.' + system + '.-=recruit'] = null
      actor = await actor.update(data)
    } else {
      actor = await createSheet(user, data, true)
    }
    if (!actor || actor.system.enlistment?.soldierId !== soldier.soldierId)
      throw Error('Could not save the soldier. Reopen enlistment to check your draft.')
    // Once the Actor exists never try to enlist it a second time, even if
    // clearing the progress record or assigning this player fails.
    try {
      await writeProgress(draftKey, expected, '')
    } catch {
      ui.notifications.warn('Soldier enlisted. Foundry could not clear the old draft.')
    }
    // A character switch can fail independently. Never replay creation over
    // an enlisted Actor, even if the sheet has already gained play changes.
    if (!user.isGM && assigned(user) !== actor.id) {
      try {
        // A borrowed soldier needs the normal GM handover to restore permissions.
        if (
          assigned(user) !== previous ||
          needsHandover(user) ||
          !(await user.update({
            character: actor.id,
            ...(firstSheet(actor) ? { ['flags.' + system + '.firstEnlisted']: actor.id } : {}),
          })) ||
          assigned(user) !== actor.id
        )
          throw Error('Handover required')
      } catch {
        ui.notifications.warn(
          'Soldier enlisted in reserve. Ask the GM to finish the switch in Squad → Player handover.',
          { permanent: true },
        )
      }
    }
    await app.close()
    await actor.sheet.render({ force: true })
  } finally {
    joining.delete(id)
  }
}

// Mount the same wizard as the standalone app, packaged locally with this system.
// Only static, route-aware resource URLs enter srcdoc.
class Generator extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: 'company-generator',
    tag: 'div',
    classes: ['bc-generator'],
    window: {
      title: 'Enlist a soldier',
      resizable: true,
      icon: 'fa-solid fa-feather',
    },
  }
  async close(options) {
    // Foundry's title-bar close and Escape also flush pending typing. Leave
    // the browser recovery copy in place if the connection has gone away.
    try {
      await this.element?.querySelector('iframe')?.company?.beforeClose?.()
    } catch {
      ui.notifications.warn(
        'Foundry could not confirm your last save. Resume in this browser before switching devices.',
      )
    }
    return super.close(options)
  }
  _onClose(options) {
    super._onClose(options)
    this.connectionChanged = undefined
    if (generator === this) generator = undefined
    const actor = this.actor
    if (blank(actor) && game.actors.get(actor.id) === actor && actor.sheet?.rendered)
      actor.sheet.render().catch(notify)
    const action = recruitment()
    if (action) {
      for (const button of document.querySelectorAll('.bc-enlist .bc-recruit'))
        button.textContent = action.label
    }
    if (manager?.rendered) manager.render().catch(notify)
    Hooks.callAll('blackCompanyRecruitClosed')
  }
  async _renderHTML() {
    const actor = this.actor
    const enlisted = actor?.system.enlistment
    if (actor && !enlisted) check(actor)
    const frame = document.createElement('iframe')
    frame.title = enlisted ? 'Private record' : 'Enlist a soldier'
    const draftKey = key(actor)
    frame.company = {
      key: draftKey,
      readProgress: () => (enlisted ? personalRecord(actor) : readProgress(draftKey)),
      saveLegacy:
        enlisted && !personalRecord(actor)
          ? async (text) => {
              if (
                !canReadRecord(actor) ||
                actor.getFlag(system, 'personalRecord') ||
                JSON.parse(text).id !== actor.system.enlistment.soldierId
              )
                throw Error('Reopen your soldier to check the record.')
              await actor.setFlag(system, 'personalRecord', {
                player: game.user.isGM ? '' : game.user.id,
                text,
              })
              if (personalRecord(actor) !== text) throw Error('Foundry could not save the record.')
            }
          : undefined,
      saveProgress: (expected, next) =>
        enqueue(async () => {
          if (generator !== this || enlisted || key(this.actor) !== draftKey)
            throw Error('Reopen this recruit before saving.')
          if (this.actor) check(this.actor)
          else if (!firstAvailable(game.user)) throw Error('Check your recruit in Actors.')
          await writeProgress(draftKey, expected, next)
        }),
      previous: !game.user.isGM && game.user.character !== actor ? game.user.character?.name : '',
      reserve: game.user.isGM,
      handover: needsHandover(game.user),
      sheetStatus: () =>
        this.actor || canEnlist(game.user)
          ? 'ready'
          : game.users.activeGM
            ? 'preparing'
            : 'offline',
      watchConnection: (refresh) => {
        this.connectionChanged = refresh
        return () => {
          if (this.connectionChanged === refresh) this.connectionChanged = undefined
        }
      },
      joinedId: enlisted?.soldierId,
      close: () => this.close(),
      join: (raw, expected) => join(this, raw, expected),
    }
    const resource = (suffix) =>
      foundry.utils.escapeHTML(
        foundry.utils.getRoute(
          'systems/' + system + '/generator.' + suffix + '?v=' + game.system.version,
        ),
      )
    frame.srcdoc =
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="' +
      resource('css') +
      '"></head><body><div id="root">Opening the Annals…</div><script type="module" src="' +
      resource('mjs') +
      '"></script></body></html>'
    return frame
  }
  _replaceHTML(frame, content) {
    content.replaceChildren(frame)
  }
}

async function openGenerator(actor) {
  if (!actor) {
    if (!firstAvailable(game.user)) throw Error('Check your current recruit in Actors.')
  } else if (actor.system.enlistment) {
    if (!canReadRecord(actor) || !saved(actor)) throw Error('Private record unavailable.')
  } else check(actor)
  if (generator && generator.actor === actor) {
    if (generator.rendered) generator.bringToFront()
    return
  }
  if (generator?.rendered) await generator.close()
  const record = !!actor?.system.enlistment
  generator = new Generator({
    position: {
      width: Math.min(innerWidth - 24, record ? 510 : 1150),
      height: Math.min(innerHeight - 42, record ? 420 : 830),
    },
    window: {
      title: record
        ? 'Private record'
        : manualRecruit(actor)
          ? 'Create a soldier'
          : game.user.isGM
            ? 'Enlist a reserve'
            : 'Enlist a soldier',
    },
  })
  generator.record = record
  generator.actor = actor
  try {
    await generator.render({ force: true })
  } catch (error) {
    generator = undefined
    throw error
  }
  if (!actor && firstAvailable(game.user) && !game.user.can('ACTOR_CREATE'))
    await game.user.setFlag(system, 'requestRecruit', Date.now())
}
export function privateRecord(actor) {
  return canReadRecord(actor) && saved(actor) ? () => openGenerator(actor).catch(notify) : undefined
}
async function showManager() {
  if (!game.user.isGM) throw Error('Only the GM can manage enlistment.')
  if (!manager?.rendered) manager = new Muster()
  await manager.render({ force: true })
  manager.bringToFront()
}
export function recruitment() {
  if (game.user.isGM) return { label: 'Enlistment', run: showManager }
  const actor = slot(game.user)
  if (actor ? !actor.isOwner || permit(actor).paused : !firstAvailable(game.user)) return
  return {
    label: saved(actor) ? 'Resume enlistment' : 'Enlist a soldier',
    run: () => openGenerator(slot(game.user)),
  }
}
export function recruitmentButton(row) {
  const action = recruitment()
  if (!action) return
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'bc-recruit'
  b.textContent = action.label
  b.onclick = () => action.run().catch(notify)
  if (game.user.isGM) row.append(b)
  else {
    b.classList.add('bc-player-recruit')
    row.prepend(b)
  }
}

export function recruitSheet(actor, samples) {
  const grant = permit(actor)
  const manual = manualRecruit(actor)
  const props = { name: actor.name }
  if (!blank(actor))
    return createElement(RecruitSheet, {
      ...props,
      message: 'Open a Soldier in the Actors directory to begin enlistment.',
    })
  if (manual || (actor.isOwner && grant?.user === game.user.id && !grant.paused)) {
    const resume = saved(actor)
    return createElement(RecruitSheet, {
      ...props,
      message: resume
        ? 'Pick up where you left off.'
        : 'Roll your history, choose your skills and collect your kit. Join the Company to fill this sheet.',
      label: resume ? 'Resume enlistment' : manual ? 'Create a soldier' : 'Enlist a soldier',
      run: () => openGenerator(actor).catch(notify),
      samples: manual && !resume && samples,
    })
  }
  return createElement(RecruitSheet, {
    ...props,
    message: grant?.paused
      ? 'Enlistment is paused. Only the GM can reopen it.'
      : grant
        ? 'This recruit is reserved for the assigned player.'
        : firstAvailable(game.user)
          ? 'Choose Enlist a soldier in Actors to start your own soldier.'
          : 'Ask the GM to open a recruit for you in Actors → Enlistment.',
    label: game.user.isGM ? 'Enlistment' : undefined,
    run: () => showManager().catch(notify),
  })
}

function refresh(actor) {
  if (!game.ready) return
  if (manager?.rendered) manager.render().catch(notify)
  if (generator && !generator.actor) {
    const recruit = slot(game.user)
    if (firstSheet(recruit)) generator.actor = recruit
    generator.connectionChanged?.()
  }
  if (generator?.rendered && generator.actor === actor && !joining.has(actor.id)) {
    if (
      !game.actors.get(actor.id) ||
      !actor.isOwner ||
      permit(actor)?.paused ||
      (actor.system.enlistment && !generator.record)
    )
      generator.close()
  }
}
for (const event of [
  'createActor',
  'updateActor',
  'deleteActor',
  'createUser',
  'updateUser',
  'deleteUser',
  'userConnected',
])
  Hooks.on(event, refresh)
