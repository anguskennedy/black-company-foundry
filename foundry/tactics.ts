import { fieldPlan, initialField } from './campaign'
import { heldFast } from './arcana'
import { down, has } from './enemies'
import { brief, hostile, side, sides } from './objectives'
import { canRoll, modes, resolveTest, sheetPlan, testBlock, type Mode } from './play'
import {
  ambushing,
  captive,
  captor,
  losesAction,
  turn,
  unit,
  type Fight,
  type Roster,
  type Result,
} from './skirmish'
import { trait } from './traits'

export type Tactic = {
  kind: 'stealth' | 'alertness' | 'pursue'
  pc: string
  foe?: string
  runner?: boolean
  edge: boolean
  pay: boolean
  adjust: number
}
export function tactics(f: Fight, r: Roster) {
  const t = turn(f, r)
  const free = t.company.filter((k) => !captor(f, r, k) && !captive(f, r, k) && !heldFast(r.pc[k]))
  const opening =
    !f.opening &&
    f.round === 1 &&
    !t.result &&
    !f.pending &&
    !f.bonus &&
    !f.units.some((u) => u.spent)
  const groups = opening
    ? free.filter((k) => [...t.foes, ...t.company].some((x) => hostile(f, r, k, x)))
    : []
  const runners = free.filter((k) => !losesAction(r.pc[k], unit(f, k)))
  // A rout can give a provisional victory. A successful pursuit reopens combat.
  const fleeing =
    brief(f).result || f.war?.final || ambushing(f)
      ? []
      : Object.keys(r.npc).filter(
          (k) =>
            r.npc[k].retreated &&
            !down(r.npc[k]) &&
            !unit(f, k).pursued &&
            runners.some((x) => hostile(f, r, x, k)),
        )
  return { groups, runners, fleeing }
}
export function tacticPlan(f: Fight, r: Roster, m: Tactic) {
  const { pc, foe, kind } = m
  const { groups, runners, fleeing } = tactics(f, r)
  const s = r.pc[pc]
  if (!s || !Number.isInteger(m.adjust) || Math.abs(m.adjust) > 2)
    throw Error('Check the roller and circumstances.')
  if (kind === 'pursue') {
    if (!foe || !fleeing.includes(foe) || !runners.includes(pc) || !hostile(f, r, pc, foe))
      throw Error('Choose an escaping enemy and a free pursuer.')
    if (m.runner && !trait(s, 'Runner')) throw Error('Runner is unavailable.')
    const skill = m.runner ? 'strength' : 'agility'
    const { test, plus, minus } = sheetPlan(
      s,
      {
        id: 'pursue',
        name: 'Pursuit',
        rating: s.skills[skill].rating,
        skill,
        risk: m.runner ? 'Runner' : undefined,
        detail: '',
      },
      { combat: true },
    )
    if (has(r.npc[foe], 'Hunter')) minus.push('Hunter')
    const net = plus.length - minus.length + m.adjust
    const mode: Mode =
      net < 0
        ? m.pay && !m.runner && canRoll(s, 'pay', net)
          ? 'pay'
          : 'snag'
        : net >= 3
          ? 'free'
          : net > 0 && m.edge && !m.runner && canRoll(s, 'edge')
            ? 'edge'
            : 'normal'
    const error = testBlock(s, test, mode, net)
    if (error) throw Error(error)
    const notes = [
      m.runner ? 'Runner · risk 1 stress' : '',
      plus.length ? 'Edge · ' + plus.join(', ') : '',
      minus.length ? 'Snag · ' + minus.join(', ') : '',
    ].filter(Boolean)
    return { test, mode, net, notes, fixed: test.risk }
  }
  if (!groups.includes(pc) || !['stealth', 'alertness'].includes(kind))
    throw Error('Check for an ambush before the first action.')
  const participants = groups.filter((k) => side(f, r, k) === side(f, r, pc))
  const party = Object.fromEntries(
    participants.map((k) => [k, { s: r.pc[k], name: r.names[k], combat: true, owned: true }]),
  )
  const hunter = turn(f, r).foes.some((k) => hostile(f, r, k, pc) && has(r.npc[k], 'Hunter'))
  const plan = fieldPlan(party, pc, {
    ...initialField,
    participants,
    skill: kind,
    edge: m.edge,
    pay: m.pay,
    adjust: m.adjust - Number(hunter),
  })
  if (hunter) plan.notes.push('Snag · Hunter')
  return plan
}
export function tacticResult(
  f: Fight,
  r: Roster,
  m: Tactic,
  dice: number[],
  first?: number[],
): Result {
  const { pc, foe, kind } = m
  const { test, net, notes, mode } = tacticPlan(f, r, m)
  const roll = resolveTest(r.pc[pc], test, mode, dice, net, first)
  const fight = structuredClone(f)
  fight.revision++
  fight.opening = 'checked'
  const changes: Result['changes'] = { [pc]: roll.changes }
  const title =
    r.names[pc] + ' · ' + (kind === 'pursue' ? 'Pursue ' + r.names[foe!] : 'Group ' + kind)
  const lines = [
    ...notes,
    test.skill + ' ' + test.rating + '% · ' + modes[mode] + ' · ' + dice.join(' / '),
    ...roll.hints,
  ]
  let outcome = 'Ordinary combat'
  if (kind === 'pursue' && foe) {
    const u = unit(fight, foe)
    if (roll.ok) {
      changes[foe] = { retreated: false }
      outcome = 'Caught · resume combat'
    } else {
      u.pursued = true
      outcome = 'Escaped'
    }
  } else if (roll.ok === (kind === 'stealth')) {
    const team = side(f, r, pc)
    fight.opening =
      kind === 'stealth'
        ? team === 'company'
          ? 'company'
          : 'opposition'
        : team === 'company'
          ? 'opposition'
          : 'company'
    outcome = sides[fight.opening] + ' ambush'
    lines.push('One opening round · +1 damage. No counterattacks.')
  }
  fight.last = title + ' · ' + roll.outcome + ' · ' + outcome
  return { fight, changes, title, outcome: roll.outcome + ' · ' + outcome, lines, offer: false }
}
