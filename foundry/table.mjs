import { createElement } from 'react'
import { reactWindow, encounterRequests, currentCall, submitted } from './encounter.mjs'
import { squadRequests, openSquad } from './squad-actions.mjs'
import { concerned } from './campaign-actions.mjs'
import { approachFor } from './field'
import { spells } from '../src/rules/spells'
import { requestKind } from './requests'
import { recruitment } from './recruitment.mjs'
import { playerGuideShortcut, registerPlayerGuide } from './player-guide.mjs'
import { TableView } from './table-view'

const id = 'black-company'
const { Hooks } = foundry.helpers
const error = (e) =>
  ui.notifications.error(foundry.utils.escapeHTML(e.message || 'Check the request.'))
let desk,
  skillRequest,
  scheduled = false,
  count = 0
const working = new WeakSet()

// The card and the table share handlers including the original dice, locks,
// ownership and revision checks. A second click cannot open another review.
function controls(message) {
  const actions = []
  function add(label, job, group = false) {
    actions.push({
      label,
      group,
      run: async () => {
        if (working.has(message)) return
        working.add(message)
        try {
          return await job()
        } finally {
          working.delete(message)
          refresh()
        }
      },
    })
  }
  encounterRequests(message, add)
  squadRequests(message, add)
  skillRequest(message, add)
  return actions
}
function chatControls(message, html) {
  for (const { label, run, group } of controls(message)) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = label
    b.onclick = run
    if (group) {
      const wrap = document.createElement('div')
      wrap.append(b)
      html.append(wrap)
    } else html.append(b)
  }
}

const ownerName = (k) => game.users.get(k)?.name || 'Player'
const changed = (k, stamp) => (game.actors.get(k)?._stats?.modifiedTime ?? 0) !== stamp
function actorFor(ref) {
  return (
    game.actors.contents.find((a) => a.uuid === ref) ??
    globalThis.canvas?.scene?.tokens?.contents?.find((t) => t.actor?.uuid === ref)?.actor
  )
}
function oldApproach(ticket, book) {
  const current = approachFor(book)
  return current?.carry !== ticket?.carry || current?.revision !== ticket?.revision
}
const spelled = (value) =>
  typeof value === 'string' ? value.replaceAll('-', ' ').replace(/^./, (x) => x.toUpperCase()) : ''
function requestRow(m, kind, book) {
  const ask = m.getFlag(id, kind)
  const gm = game.user.isGM
  const combat = ask.combat && game.combats.get(ask.combat)
  const revision = combat?.getFlag(id, 'skirmish')?.revision
  let waiting = !gm,
    detail = '',
    who = m.speaker?.alias || m.author.name
  if (kind === 'tacticRequest' || kind === 'tacticRoll') {
    const call = currentCall(combat)
    if (!call || call.ref !== ask.ref) return
    const rolled = submitted(call)
    if (kind === 'tacticRequest') {
      if (rolled || (!gm && call.player !== game.user.id)) return
      waiting = gm
      detail = call.order.kind + (gm ? ' · ' + ownerName(call.player) : '')
    } else if (rolled !== m) return
  } else if (kind === 'spellAsk') {
    if (!ask.step || (!gm && ask.step.player !== game.user.id)) return
    waiting = ask.step.player !== game.user.id
    const actor = actorFor(ask.actor)
    if (actor?.testUserPermission(game.user, 'OWNER')) who = actor.name
    detail = (waiting ? ownerName(ask.step.player) + ' · ' : '') + ask.step.label
  } else if (kind === 'spellReply') {
    const request = game.messages.get(ask.request)
    const sent = request?.getFlag(id, 'spellAsk')
    if (!request?.author?.isGM || !sent || sent.ref !== ask.ref || sent.step.player !== m.author.id)
      return
    detail = ask.decline ? 'Declined · close without applying' : sent.step.label
  } else if (kind === 'proposal' || kind === 'casting') {
    if (ask.combat && ask.revision !== revision) return
    if (kind === 'casting') {
      if (!actorFor(ask.caster)?.testUserPermission(m.author, 'OWNER')) return
      detail = spells.find((s) => s.id === ask.m.id)?.name || ask.m.action
    } else detail = ask.m.action
  } else if (kind === 'skillTest') {
    const actor = actorFor(ask.actor)
    if (
      !actor?.testUserPermission(m.author, 'OWNER') ||
      actor._stats.modifiedTime !== ask.stamp ||
      oldApproach(ask.ticket, book)
    )
      return
    detail = ask.key || ask.request?.id
  } else if (kind === 'treatment') {
    if (
      !actorFor(ask.roller)?.testUserPermission(m.author, 'OWNER') ||
      oldApproach(ask.approach, book)
    )
      return
    if (
      concerned(ask.roller, ask.m).some((k, i) => actorFor(k)?._stats.modifiedTime !== ask.times[i])
    )
      return
    detail = ask.m.kind
  } else if (kind === 'fieldOrder' || kind === 'moneyOrder') {
    if (
      ask.revision !== book.revision ||
      !game.actors.get(ask.m.pc)?.testUserPermission(m.author, 'OWNER')
    )
      return
    if (kind === 'fieldOrder' && ask.m.participants.some((k, i) => changed(k, ask.times[i]))) return
    if (kind === 'moneyOrder' && changed(ask.m.pc, ask.stamp)) return
    detail = ask.m.skill || ask.m.kind
  } else if (kind === 'awardRequest') {
    const row = book.session?.players.find((p) => p.player === ask.player)
    if (!row || row.choices || book.session.number !== ask.number) return
  }
  const actions = controls(m)
  if (kind === 'spellAsk' && !actions.length) return
  if (!waiting && !actions.length) return
  return { id: m.id, kind, who, detail: spelled(detail), waiting, actions }
}
function pending() {
  const rows = []
  const answered = new Set()
  const book = JSON.parse(game.settings.get(id, 'squad') || '{}')
  for (const message of game.messages?.contents ?? []) {
    const kind = requestKind(message, game.user)
    if (!kind) continue
    // A malformed or obsolete card must not block the rest of the table.
    try {
      const row = requestRow(message, kind, book)
      if (!row) continue
      if (kind === 'spellReply') answered.add(message.getFlag(id, kind).request)
      rows.push(row)
    } catch {
      continue
    }
  }
  // A reply replaces the GM's waiting row. Keep cancellation available
  // in case a participant or token moved while the owner was responding.
  const merged = rows.filter((row) => !answered.has(row.id))
  if (game.user.isGM && answered.size) {
    for (const row of merged.filter((r) => r.kind === 'spellReply')) {
      const req = game.messages.get(row.id).getFlag(id, 'spellReply').request
      const previous = rows.find((r) => r.id === req)
      if (previous) row.actions.push(...previous.actions.filter((a) => a.label === 'Cancel spell'))
    }
  }
  return merged
}

class Table extends reactWindow(foundry.applications.api.ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'company-table',
    classes: ['bc-window'],
    tag: 'div',
    position: { width: 574, height: 570 },
    window: { title: 'At the table', resizable: true, icon: 'fa-solid fa-book-open' },
  }
  async _renderHTML() {
    const a = game.user.character
    const soldier = a?.type === 'soldier' && a.isOwner ? a : undefined
    return createElement(TableView, {
      gm: game.user.isGM,
      rows: pending(),
      journal: playerGuideShortcut(),
      enlist: recruitment(),
      error,
      soldier: soldier && { label: soldier.name, run: () => soldier.sheet.render({ force: true }) },
      squad: openSquad,
      activeGM: game.users.activeGM?.name,
    })
  }
}
function label(b) {
  b.textContent = count
    ? 'Table · ' + count + (count === 1 ? ' request' : ' requests')
    : 'Table & guide'
  b.title = 'Open requests and quick guide'
}
export function tableButton(row) {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'bc-table-open'
  label(b)
  b.onclick = async () => {
    try {
      if (!desk?.rendered) desk = new Table()
      await desk.render({ force: true })
      desk.bringToFront?.()
    } catch (e) {
      error(e)
    }
  }
  row.append(b)
  return b
}
function refresh() {
  if (scheduled || !globalThis.requestAnimationFrame || !game.ready) return
  scheduled = true
  requestAnimationFrame(() => {
    scheduled = false
    count = pending().filter((row) => !row.waiting).length
    document.querySelectorAll('.bc-table-open').forEach(label)
    if (desk?.rendered) desk.render().catch(error)
  })
}
export function registerTable(skill) {
  skillRequest = skill
  registerPlayerGuide(refresh)
  Hooks.on('renderChatMessageHTML', chatControls)
  Hooks.on('blackCompanyHeader', (header) => {
    if (header.closest('#company-table') || header.querySelector('.bc-table-open')) return
    const button = tableButton(header)
    header.querySelector('.window-title')?.after(button)
  })
  for (const event of [
    'ready',
    'canvasReady',
    'createCombat',
    'updateCombat',
    'deleteCombat',
    'createActor',
    'updateActor',
    'deleteActor',
    'updateToken',
    'deleteToken',
    'updateUser',
    'userConnected',
    'blackCompanyApproach',
    'blackCompanyRecruitClosed',
    'createChatMessage',
    'updateChatMessage',
    'deleteChatMessage',
  ])
    Hooks.on(event, refresh)
}
