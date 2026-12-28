import { createElement } from 'react'
import { reactWindow } from './encounter.mjs'
import { squadWrite } from './approach.mjs'
import { newSoldier, readSoldier } from './play'
import { recruitKey, checkRecruit } from './recruit'
import { RecruitmentPanel } from './recruitment-panel'

const system = 'black-company'
const { Hooks } = foundry.helpers
const notify = (e) =>
  ui.notifications.error(foundry.utils.escapeHTML(e.message || 'Check enlistment.'))
const blank = (a) => a?.type === 'soldier' && !a.isToken && !a.pack && !a.system.enlistment
const permit = (a) => a?.getFlag?.(system, 'recruit')
const slot = (user) => game.actors.contents.find((a) => blank(a) && permit(a)?.user === user.id)
const assigned = (user) => (user.isGM ? '' : user.character?.id || '')
const key = (actor) => recruitKey(game.world.id, game.user.id, actor.id)
const saved = (a) => {
  if (!game.world?.id) return false
  try {
    return !!localStorage.getItem(key(a))
  } catch {
    return false
  }
}
let manager, generator
const joining = new Set()

export function soldierData(soldier) {
  const img = 'systems/black-company/' + (soldier.spells.length ? 'sorcerer.svg' : 'mark.svg')
  return {
    name: soldier.nickname,
    type: 'soldier',
    system: newSoldier(soldier),
    img,
    prototypeToken: { actorLink: true, name: soldier.nickname, texture: { src: img } },
  }
}

// A normal player needs only ownership of this one blank world Actor. No socket
// can ask the GM to run arbitrary updates or create Actors for other players.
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
  const created = await foundry.documents.Actor.create(
    {
      name: user.isGM ? 'New reserve' : 'Recruit · ' + user.name,
      type: 'soldier',
      img: 'systems/black-company/mark.svg',
      ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE, [user.id]: level },
      flags: { [system]: { recruit } },
    },
    { renderSheet: false },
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
    window: { title: 'Company enlistment', resizable: true, icon: 'fa-solid fa-feather' },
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
          state: !a ? 'closed' : permit(a).paused ? 'paused' : 'open',
        }
      })
    const reserve = slot(game.user)
    return createElement(RecruitmentPanel, {
      rows,
      reserve: reserve && saved(reserve) ? 'Resume reserve' : 'Enlist a reserve',
      run: (ids, action) => manage(ids, action, rows),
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

async function join(app, text) {
  const actor = app.actor
  const user = game.user
  if (generator !== app || !app.rendered || joining.has(actor.id))
    throw Error('Check your open recruit before finishing.')
  check(actor)
  const soldier = readSoldier(text)
  if (game.actors.contents.some((a) => a.system.enlistment?.soldierId === soldier.soldierId))
    throw Error('This soldier has already joined the Company.')
  const previous = assigned(user)
  joining.add(actor.id)
  try {
    const result = await actor.update({
      ...soldierData(soldier),
      ['flags.' + system + '.-=recruit']: null,
    })
    if (!result || actor.system.enlistment?.soldierId !== soldier.soldierId)
      throw Error('Could not save the soldier. Reopen enlistment to check your draft.')
    // A character switch can fail independently. Never replay creation over
    // an enlisted Actor, even if the sheet has already gained play changes.
    if (!user.isGM && assigned(user) !== actor.id) {
      try {
        // A borrowed soldier needs the normal GM handover to restore permissions.
        if (
          assigned(user) !== previous ||
          needsHandover(user) ||
          !(await user.update({ character: actor.id })) ||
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
    joining.delete(actor.id)
  }
}

// Mount the same wizard as the standalone app, packaged locally with this system.
// Only static, route-aware resource URLs enter srcdoc. The private draft lives in
// the frame. The parent receives just the validated shareable soldier on Join.
class Generator extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: 'company-generator',
    tag: 'div',
    classes: ['bc-generator'],
    window: { title: 'Enlist a soldier', resizable: true, icon: 'fa-solid fa-feather' },
  }
  _onClose(options) {
    super._onClose(options)
    if (generator === this) generator = undefined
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
    const enlisted = actor.system.enlistment
    if (!enlisted) check(actor)
    const frame = document.createElement('iframe')
    frame.title = enlisted ? 'Private record' : 'Enlist a soldier'
    frame.company = {
      key: key(actor),
      previous: !game.user.isGM && game.user.character !== actor ? game.user.character?.name : '',
      reserve: game.user.isGM,
      handover: needsHandover(game.user),
      joinedId: enlisted?.soldierId,
      close: () => this.close(),
      join: (raw) => join(this, raw),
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
  if (actor.system.enlistment) {
    if (!actor.isOwner || !saved(actor)) throw Error('Your private record is not in this browser.')
  } else check(actor)
  if (generator?.rendered) {
    if (generator.actor === actor) {
      generator.bringToFront()
      return
    }
    await generator.close()
  }
  const record = !!actor.system.enlistment
  generator = new Generator({
    position: {
      width: Math.min(innerWidth - 24, record ? 510 : 1150),
      height: Math.min(innerHeight - 42, record ? 420 : 830),
    },
    window: {
      title: record ? 'Private record' : game.user.isGM ? 'Enlist a reserve' : 'Enlist a soldier',
    },
  })
  generator.record = record
  generator.actor = actor
  await generator.render({ force: true })
}
export function privateRecord(actor) {
  return actor.isOwner && !actor.isToken && saved(actor)
    ? () => openGenerator(actor).catch(notify)
    : undefined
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
  if (!actor || !actor.isOwner || permit(actor).paused) return
  return {
    label: saved(actor) ? 'Resume enlistment' : 'Enlist a soldier',
    run: () => openGenerator(actor),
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
  row.append(b)
}

export function recruitSheet(actor) {
  const grant = permit(actor)
  if (!grant) return
  const mine = actor.isOwner && grant.user === game.user.id && !grant.paused
  return createElement(
    'div',
    { className: 'bc-paper bc-empty' },
    createElement('h2', null, actor.name),
    createElement('p', null, grant.paused ? 'Enlistment paused.' : 'Awaiting enlistment.'),
    mine &&
      createElement(
        'button',
        { type: 'button', onClick: () => openGenerator(actor).catch(notify) },
        saved(actor) ? 'Resume enlistment' : 'Enlist a soldier',
      ),
    game.user.isGM &&
      !mine &&
      createElement(
        'button',
        { type: 'button', onClick: () => showManager().catch(notify) },
        'Enlistment',
      ),
  )
}

function refresh(actor) {
  if (!game.ready) return
  if (manager?.rendered) manager.render().catch(notify)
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
])
  Hooks.on(event, refresh)
