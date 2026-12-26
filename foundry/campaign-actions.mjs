import { snapshot, checkApproach, withApproach, checkRuling } from './approach.mjs'
import { awaiting } from './session'
import { inCombat } from './encounter.mjs'
import { advancement, fieldPlan, fieldResult, marked, accept } from './campaign'
import { milestone, count, weaponKey } from './service'
import { spendShot, throwWeapon, enchant } from './arcana'
import { grade, modes, damage, stresses, diceCount } from './play'
import { cap } from '../src/rules/tables'
import { testRoll, values, postRoll } from './rolls.mjs'
const id = 'black-company'
const key = (a) => a.uuid ?? a.id
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const mode = () => game.settings.get('core', 'messageMode')
const publicMode = () => ['public', 'ic'].includes(mode())
export function card(title, summary, lines) {
  const el = document.createElement('section')
  el.className = 'bc-chat'
  for (const [i, text] of [title, summary, ...lines].entries()) {
    const row = document.createElement(i === 0 ? 'small' : i === 1 ? 'strong' : 'div')
    row.textContent = text.replaceAll('[[', '［［').replaceAll('@', '＠')
    el.append(row)
  }
  return el.outerHTML
}
function roster(actor) {
  const actors = new Map()
  function add(a) {
    if (
      a?.type === 'soldier' &&
      a.system.enlistment &&
      (game.user.isGM || a.isOwner || a.testUserPermission?.(game.user, 'OBSERVER'))
    )
      actors.set(key(a), a)
  }
  add(actor)
  for (const a of game.actors?.contents ?? []) add(a)
  for (const t of globalThis.canvas?.scene?.tokens?.contents ?? [])
    if (!t.actorLink && (!t.hidden || game.user.isGM)) add(t.actor)
  const party = Object.fromEntries(
    [...actors].map(([k, a]) => [
      k,
      {
        name: a.token ? a.token.name + ' (token)' : a.name,
        s: snapshot(a),
        combat: inCombat(a),
        owned: game.user.isGM || a.isOwner,
      },
    ]),
  )
  return { party, actors }
}
const dataFor = (a) => ({
  speaker: foundry.documents.ChatMessage.getSpeaker({ actor: a, token: a.token }),
})
const systemPatch = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => ['system.' + k, v]))
export const concerned = (roller, m) => [
  ...new Set([
    roller,
    ...(m.kind === 'group' ? m.participants : []),
    ...(m.target && m.kind !== 'group' ? [m.target] : []),
  ]),
]
function check(before, roller, m) {
  const now = roster().party
  for (const k of concerned(roller, m))
    if (!before[k] || !same(before[k], now[k]))
      throw Error('The squad changed. Refresh the sheet and check the roll.')
}
function fieldCard(party, roller, result, manual = false, proposal = false) {
  const { test, mode, roll, changes, notes } = result
  const lines = [...notes]
  for (const [k, p] of Object.entries(changes)) {
    const effects = []
    if (p.damage !== undefined) effects.push(damage[p.damage])
    if (p.stress !== undefined) effects.push(stresses[p.stress])
    if (p.resilience !== undefined)
      effects.push('Resilience · ' + p.resilience + ' of ' + party[k].s.magnitude + ' marked')
    if (p.treated) effects.push('Treated')
    if (p.infection === false) effects.push('Infection cleared')
    if (p.scarPending) effects.push('Resolve a lasting flaw under Wounds')
    if (p.scarPending === false) effects.push('Surgery successful')
    if ('conditions.Sick' in p)
      effects.push(
        p['conditions.Sick']
          ? 'Sick'
          : enchant(party[k].s, 'affliction')
            ? 'Illness cured · still Sick from Affliction'
            : 'Sickness cured',
      )
    if (p['skills.' + test.skill + '.advancement']) effects.push('Mark ' + cap(test.skill))
    if (effects.length) lines.push(party[k].name + ' · ' + effects.join(' · '))
  }
  if (manual) lines.push('Private roll. Apply the result manually.')
  if (proposal) lines.push('Pending GM review. No changes applied.')
  return card(
    party[roller].name +
      ' · ' +
      test.name +
      ' · ' +
      cap(test.skill) +
      ' ' +
      test.rating +
      '% · ' +
      modes[mode],
    roll.outcome + ' · ' + roll.dice[roll.kept],
    lines,
  )
}
async function applyField(before, roller, m, result) {
  const { party, actors } = before
  check(party, roller, m)
  return withApproach(party[roller].s.approach, async () => {
    const linked = [],
      local = []
    for (const [k, p] of Object.entries(result.changes)) {
      const a = actors.get(k)
      if (!game.user.isGM && !a.isOwner) throw Error('The GM must apply this treatment.')
      if (a.isToken) local.push([a, systemPatch(p)])
      else linked.push({ _id: a.id, ...systemPatch(p) })
    }
    try {
      if (linked.length) await foundry.documents.Actor.updateDocuments(linked)
      for (const [a, p] of local) if (!(await a.update(p))) throw Error('The token did not update.')
      for (const [k, p] of Object.entries(result.changes)) {
        const now = actors.get(k).system.toObject()
        for (const [field, v] of Object.entries(p))
          if (!same(foundry.utils.getProperty(now, field), v))
            throw Error('The treatment was not saved.')
      }
    } catch (error) {
      for (const [k, p] of Object.entries(result.changes)) {
        const a = actors.get(k),
          undo = {}
        for (const [field, v] of Object.entries(p)) {
          const old = foundry.utils.getProperty(party[k].s, field)
          if (!same(old, v) && same(foundry.utils.getProperty(a.system, field), v))
            undo[field] = old
        }
        if (Object.keys(undo).length) await a.update(systemPatch(undo))
      }
      throw error
    }
  })
}
async function field(before, roller, m) {
  const { party, actors } = before
  if (!party[roller]?.owned) throw Error('Choose a soldier you own.')
  if (m.adjust) checkRuling(m.adjust)
  const { test, mode: how } = fieldPlan(party, roller, m)
  const visibility = mode(),
    manual = !publicMode()
  check(party, roller, m)
  const { roll, dice, first } = await testRoll(party[roller].s, test, how, visibility)
  const result = fieldResult(party, roller, m, dice, first)
  const approach = party[roller].s.approach
  const proposal =
    !manual &&
    !game.user.isGM &&
    (approach || Object.keys(result.changes).some((k) => !party[k].owned))
  const data = {
    ...dataFor(actors.get(roller)),
    content: fieldCard(party, roller, result, manual, proposal),
  }
  if (proposal)
    data.flags = {
      [id]: {
        treatment: {
          roller,
          approach,
          m,
          summary: fieldCard(party, roller, result),
          times: concerned(roller, m).map((k) => actors.get(k)._stats?.modifiedTime ?? 0),
        },
      },
    }
  if (!(await postRoll(roll, data, visibility))) throw Error('No chat message. Check the sheets.')
  if (!manual && !proposal) await applyField(before, roller, m, result)
  if (proposal) ui.notifications.info('Treatment sent to the GM for review.')
}
export async function reviewTreatment(message) {
  const request = message.getFlag(id, 'treatment')
  if (!game.user.isGM || !request || message.blind || message.whisper.length)
    throw Error('Expired treatment.')
  const { roller, m, times, summary } = request
  const before = roster(),
    { party, actors } = before
  if (
    !actors.get(roller)?.testUserPermission(message.author, 'OWNER') ||
    ![
      'aid',
      'stitches',
      'rest',
      'surgery',
      'medicine',
      'group',
      'recover',
      'follow',
      'trauma',
    ].includes(m.kind) ||
    (m.kind === 'group' &&
      m.participants.some((k) => !actors.get(k)?.testUserPermission(message.author, 'OBSERVER'))) ||
    !same(
      times,
      concerned(roller, m).map((k) => actors.get(k)?._stats?.modifiedTime ?? 0),
    )
  )
    throw Error('Treatment or participants changed.')
  if (m.adjust) checkRuling(m.adjust, false)
  checkApproach(request.approach)
  const plan = fieldPlan(party, roller, m),
    rolls = message.rolls
  if (
    ![1, 2].includes(rolls.length) ||
    rolls.some((r) => r.formula !== diceCount(plan.mode) + 'd100')
  )
    throw Error('Roll no longer matches the test.')
  const result = fieldResult(
    party,
    roller,
    m,
    values(rolls.at(-1)),
    rolls.length === 2 ? values(rolls[0]) : undefined,
  )
  const content = fieldCard(party, roller, result)
  if (summary !== content) throw Error('The proposed result changed.')
  if (
    !(await foundry.applications.api.DialogV2.confirm({
      window: { title: 'Apply treatment?' },
      content,
      yes: { label: 'Apply treatment' },
    }))
  )
    return
  await applyField(before, roller, m, result)
  await message.update({ content, ['flags.' + id + '.-=treatment']: null })
}
async function die(formula) {
  return new foundry.dice.Roll(formula).evaluate({ allowInteractive: true })
}
export function campaign(sheet) {
  const a = sheet.actor,
    self = key(a),
    before = roster(a)
  const waiting = () =>
    a.system.squadSession ? awaiting(JSON.parse(game.settings.get(id, 'squad')), a.id) : []
  return {
    self,
    party: before.party,
    waiting: waiting(),
    gm: game.user.isGM,
    async run(request) {
      if (!sheet.isEditable) throw Error('Only an owner can use this sheet.')
      const { type } = request
      if (type === 'field') {
        try {
          return await field(before, request.roller, request.move)
        } finally {
          if (sheet.rendered) await sheet.render()
        }
      }
      const s = before.party[self].s
      if (!same(snapshot(a), s)) throw Error('The sheet has changed. Reopen it.')
      if (['review', 'finishEmpty', 'accept'].includes(type) && waiting().length)
        throw Error('Finish the player choices on Squad → Session first.')
      if (type === 'accept') return sheet.save(accept(s))
      if (type === 'finishEmpty') {
        if ((!s.sessionAwards.length && !s.squadSession) || marked(s, ['', '', '']).length)
          throw Error('Review marked skills first.')
        if (
          await foundry.applications.api.DialogV2.confirm({
            window: { title: 'Finish session without marks?' },
            content: s.squadSession
              ? '<p>Close this soldier’s session with no marked skills?</p>'
              : '<p>Decline any remaining squad awards for this soldier?</p>',
          })
        ) {
          if (!same(snapshot(a), s)) throw Error('The sheet changed. Check the session again.')
          await sheet.save({ sessions: s.sessions + 1, sessionAwards: [], squadSession: 0 })
        }
        return
      }
      if (type === 'milestone') {
        if (!game.user.isGM) throw Error('The GM awards milestones.')
        return sheet.save(milestone(s, request.choice))
      }
      if (!publicMode()) throw Error('Select Public in Chat before recording a campaign roll.')
      const visibility = mode()
      if (type === 'review') {
        const keys = marked(s, request.bonus)
        if (!keys.length) throw Error('Choose at least one marked skill.')
        const rolls = [],
          review = [],
          patch = {}
        for (const k of keys) {
          const r = await die('1d100'),
            n = values(r)[0],
            g = grade(n, s.skills[k].rating)
          rolls.push(r)
          let dice = []
          if (g < 2) {
            const d4 = await die((g === 0 ? 2 : 1) + 'd4')
            rolls.push(d4)
            dice = values(d4)
          }
          review.push(advancement(s, k, n, dice))
          patch['skills.' + k + '.advancement'] = true
        }
        const lines = review.map(
          (x) => cap(x.skill) + ' · ' + x.roll + ' vs ' + x.rating + '% · +' + x.gain,
        )
        await sheet.post(
          s,
          rolls,
          visibility,
          card(a.name + ' · Session ' + (s.sessions + 1), 'Advancement review', lines),
          { ...patch, review },
        )
      } else if (
        type === 'head' &&
        s.unconscious &&
        s.injuries.includes('Head') &&
        !s.headMinutes
      ) {
        const r = await die('1d10'),
          n = values(r)[0]
        await sheet.post(
          s,
          r,
          visibility,
          card(a.name + ' · Head injury', n + ' minutes unconscious', []),
          { headMinutes: n },
        )
      } else throw Error('Unavailable campaign action.')
    },
  }
}
export function expend(s, test, result) {
  const w = test.weapon
  if (!test.ranged || !w || (!w.ammunition && !result.ok && result.critical)) return {}
  const id = w.ammunition?.id ?? weaponKey(w.id)
  const left = count(s, id) - 1
  result.hints.push((w.ammunition?.name ?? w.name) + ' remaining · ' + left)
  return w.ammunition ? spendShot(s, id, left) : throwWeapon(s, id, left)
}
