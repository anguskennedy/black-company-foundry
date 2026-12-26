import { heldFast, ward } from './arcana'
import {
  able,
  sheetPlan,
  diceCount,
  blocked,
  damage,
  grade,
  incoming,
  resolveTest,
  snags,
  type Mode,
  type Live,
} from './play'
import { castingBlock, interrupt } from './sorcery'
import { brief, side } from './objectives'
import { profiles, type Profile } from './enemies'
import {
  start,
  resolveFalls,
  ambushing,
  captor,
  captive,
  turn,
  unit,
  resolve,
  move,
  preview,
  losesAction,
  type Fight,
  type Roster,
  type Result,
} from './skirmish'

export type Draw = (count: number, faces?: number) => Promise<number[]>
export type War = {
  outnumbered: boolean
  training: number
  support: number
  wins: number
  losses: number
  resolved: number
  caster: string
  contribution: string
  power: number
  captures: { id: string; escaped: boolean }[]
  final: null | { won: boolean; die: number; rate: number; reason: string }
  lossesNpc: string[]
}
export function war(): War {
  return {
    outnumbered: false,
    training: 0,
    support: 0,
    wins: 0,
    losses: 0,
    resolved: 0,
    caster: '',
    contribution: '',
    power: 0,
    captures: [],
    final: null,
    lossesNpc: [],
  }
}
export const soldiers = (f: Fight, r: Roster) =>
  Object.keys(r.pc).filter((k) => side(f, r, k) === 'company')
// Committing a preparation spends the same action as casting on the board.
// Both the captive and the soldier maintaining the restraint are occupied.
export function battleCasters(f: Fight, r: Roster, t = turn(f, r)) {
  if (!f.war || t.result || f.war.caster || t.reacting || ambushing(f)) return []
  return t.pcs.filter((k) => {
    const s = r.pc[k],
      u = unit(f, k)
    return (
      side(f, r, k) === 'company' &&
      s.prepared.length > 0 &&
      s.stress < 2 &&
      !u.follow &&
      !losesAction(s, u) &&
      !captor(f, r, k) &&
      !captive(f, r, k) &&
      !castingBlock(s)
    )
  })
}
export function enemyBattleCaster(f: Fight, r: Roster, k: string) {
  const n = r.npc[k]
  return (
    !!n?.magnitude &&
    side(f, r, k) === 'opposition' &&
    !captor(f, r, k) &&
    !captive(f, r, k) &&
    !n.severed &&
    !n.veiled &&
    n.field !== 'dead'
  )
}
export const pressure = (f: Fight, r: Roster, k: string) =>
  f.war && able(r.pc[k])
    ? Math.max(0, 1 + Number(f.war.outnumbered) - (unit(f, k).attacksFaced ?? 0))
    : 0
export function battleOdds(f: Fight, r: Roster) {
  const w = f.war!
  const squad = soldiers(f, r)
  const results = squad.map((k) => unit(f, k).attackResult).filter(Boolean)
  const hit = results.filter((x) => x === 'hit').length,
    miss = results.length - hit
  const net = Number(hit > 0 && hit >= miss) + w.training + w.support
  const finalNet = !w.wins ? -1 : w.wins >= w.losses ? 1 : 0
  return { hit, miss, net, finalNet, squad, remaining: squad.filter((k) => pressure(f, r, k)) }
}
export function casualties(die: number) {
  const won = grade(die, 50) >= 2
  const a = Math.floor(die / 10) || 10,
    b = die % 10 || 10
  return { won, die, rate: won ? Math.min(a, b) : a + b }
}
const reasons = [
  'Unexpected major sorcery',
  'Enemy reinforcements',
  'Enemy reinforcements',
  'Enemy reinforcements',
  'Bad terrain',
  'Failure of allied command',
  'Failure of allied command',
  'Allies exhausted or inexperienced',
  'Allies exhausted or inexperienced',
  'Allies deserted or changed sides',
]
export type WarOrder =
  | { kind: 'configure'; training: number; support: number; outnumbered: boolean }
  | { kind: 'opposition'; id: string; slot: number }
  | { kind: 'back'; id: string; spell: string; description: string }
  | { kind: 'assault'; id: string; profile: Profile; dodge: boolean; risk: boolean }
  | { kind: 'roll'; captureRisk?: Record<string, boolean> }
  | { kind: 'final' }
  | { kind: 'casualty'; id: string; tough: boolean }
export function report(
  f: Fight,
  title: string,
  outcome: string,
  lines: string[] = [],
  changes: Result['changes'] = {},
): Result {
  f.revision++
  f.last = title + ' · ' + outcome
  return { fight: f, title, outcome, lines, changes, offer: false }
}
const companyRoll = async (draw: Draw, net: number, rating = 50) => {
  const dice = await draw(net ? 2 : 1)
  const die = dice.reduce((a, b) => ((grade(b, rating) - grade(a, rating)) * net > 0 ? b : a))
  return {
    die,
    ok: grade(die, rating) >= 2,
    text:
      (net > 0 ? 'Edge' : net < 0 ? 'Snag' : 'Normal') +
      ' · ' +
      dice.join(' / ') +
      ' vs ' +
      rating +
      '% → ' +
      die,
  }
}
export function captureDue(w: War, s: Live, id: string) {
  return !able(s) && s.damage < 5 && !w.captures.some((x) => x.id === id)
}
export function capturePlan(s: Live, won: boolean, risk = true) {
  const luck = {
    id: 'capture',
    name: 'Avoid capture',
    skill: 'luck' as const,
    rating: 50,
    detail: '',
  }
  // The round's Edge applies to the next test, here capture. It does not stack with a previous win.
  const plan = sheetPlan({ ...s, battleEdge: s.battleEdge || won }, luck)
  const mode: Mode = !risk && plan.mode === 'edge' ? 'normal' : plan.mode
  return { ...plan, mode }
}
export async function battle(f: Fight, r: Roster, m: WarOrder, draw: Draw): Promise<Result> {
  const next = structuredClone(f),
    w = (next.war ??= war()),
    t = turn(f, r),
    changes: Result['changes'] = {},
    lines: string[] = []
  if (ambushing(f) && !t.result) throw Error('Finish the ambush first.')
  if (m.kind === 'casualty') {
    if (!w.final || !r.npc[m.id] || w.lossesNpc.includes(m.id))
      throw Error('Choose an unchecked NPC after the final roll.')
    const [n] = await draw(1),
      rate = w.final.rate
    const hit = m.tough && n % 2 ? 0 : n <= rate ? 5 : n <= 2 * rate ? 2 : 0
    w.lossesNpc.push(m.id)
    if (hit) changes[m.id] = { damage: Math.max(hit, r.npc[m.id].damage) }
    return report(
      next,
      r.names[m.id],
      hit ? damage[hit] : 'Spared',
      ['Casualty roll · ' + n + (m.tough ? ' · even only' : '')],
      changes,
    )
  }
  if (w.final) throw Error('Company result already recorded.')
  if (m.kind === 'configure') {
    if (![m.training, m.support].every((x) => [-1, 0, 1].includes(x)) || !soldiers(f, r).length)
      throw Error('Choose Company soldiers and battle conditions.')
    Object.assign(w, { training: m.training, support: m.support, outnumbered: m.outnumbered })
    return report(
      next,
      'Major battle',
      w.outnumbered ? 'Two attacks per soldier' : 'One attack per soldier',
    )
  }
  if (!f.war) throw Error('Start a major battle first.')
  const { hit, miss, net, finalNet, squad, remaining } = battleOdds(f, r)
  if (m.kind === 'final') {
    if (
      !t.result ||
      (w.resolved !== f.round &&
        !(brief(f).rule === 'rounds' && w.resolved === f.round - 1 && f.round > f.goal))
    )
      throw Error('Resolve the objective and the last Company round first.')
    const roll = await companyRoll(draw, finalNet),
      result = casualties(roll.die)
    const reason = result.won ? '' : reasons[(await draw(1, 10))[0] - 1]
    w.final = { ...result, reason }
    return report(
      next,
      'Company · ' + w.wins + ' won, ' + w.losses + ' lost',
      result.won ? 'Company victory' : 'Company defeat',
      [
        'Soldiers · ' + t.result,
        roll.text,
        result.rate + '% slain · ' + result.rate + '% wounded',
        reason,
      ].filter(Boolean),
    )
  }
  if (w.resolved === f.round) throw Error('This round is already resolved.')
  if (m.kind === 'opposition') {
    const n = r.npc[m.id],
      u = unit(next, m.id)
    if (
      !enemyBattleCaster(f, r, m.id) ||
      !n.slots?.[m.slot] ||
      m.slot >= 2 + (n.magnitude ?? 0) ||
      n.usedSlots?.includes(m.slot) ||
      !t.reacting ||
      !t.targets.includes(m.id)
    )
      throw Error('Choose an enemy sorcerer with a ready spell and an action.')
    u.spent = true
    if (next.pending === m.id) next.pending = ''
    changes[m.id] = { usedSlots: [...(n.usedSlots ?? []), m.slot], magicFocus: '' }
    next.hits = Math.max(0, next.hits - (n.magnitude ?? 0))
    return report(
      next,
      r.names[m.id] + ' · ' + n.slots[m.slot],
      '−' + n.magnitude + ' objective successes',
      [],
      changes,
    )
  }
  if (m.kind === 'back') {
    const s = r.pc[m.id],
      u = unit(next, m.id)
    if (
      !battleCasters(f, r, t).includes(m.id) ||
      !m.description.trim() ||
      !s.prepared.some((x) => x.id === m.spell)
    )
      throw Error('Choose a ready sorcerer with a prepared spell, a plan and room for stress.')
    w.caster = m.id
    w.power = s.skills.power.rating
    w.contribution = m.description.trim().slice(0, 200)
    if (t.phase === 'Extra action') next.bonus = ''
    else u.spent = true
    changes[m.id] = interrupt(s, {
      prepared: s.prepared.filter((x) => x.id !== m.spell),
      stress: s.stress + 1,
    })
    if (s.magnitude) next.hits = Math.min(999, next.hits + s.magnitude)
    return report(
      next,
      r.names[m.id] + ' · ' + m.spell,
      s.magnitude ? '+' + s.magnitude + ' objective successes' : 'Power replaces Luck',
      [w.contribution, 'Take 1 stress and spend the preparation.'],
      changes,
    )
  }
  if (m.kind === 'assault') {
    if (
      !remaining.includes(m.id) ||
      !['Enemies', 'Round over'].includes(t.phase) ||
      !Object.hasOwn(profiles, m.profile)
    )
      throw Error('Finish soldier actions and choose an exposed soldier.')
    // A soldier faces the wider army even if the scene has too few opposing tokens.
    const id = '__frontRank',
      army = { profile: m.profile, damage: 0, retreated: false, notes: '' }
    const rr = {
      ...r,
      npc: { ...r.npc, [id]: army },
      names: { ...r.names, [id]: profiles[m.profile].name },
    }
    const temp = start({ pc: {}, npc: { [id]: army }, names: {} })
    const trial = { ...next, pending: id, units: [...next.units, ...temp.units] }
    const action = { ...move, pc: m.id, foe: id, action: m.dodge ? 'defend' : 'take', edge: m.risk }
    const p = preview(trial, rr, action)
    if (p.errors.length) throw Error(p.errors.join(' '))
    const result = resolve(trial, rr, action, p.test ? await draw(p.mode === 'normal' ? 1 : 2) : [])
    result.fight.units.pop()
    return result
  }
  if (
    m.kind !== 'roll' ||
    (!t.result && (!['Enemies', 'Round over'].includes(t.phase) || remaining.length))
  )
    throw Error('Finish soldier actions and resolve incoming attacks first.')
  const caster = r.pc[w.caster]
  const approach = caster && !caster.magnitude ? caster.approach : undefined
  if (approach) lines.push('Previous approach · ' + (approach.carry > 0 ? 'Edge' : 'Snag'))
  if (caster?.battleEdge && !caster.magnitude) changes[w.caster] = { battleEdge: false }
  const roll = await companyRoll(
    draw,
    net +
      (approach?.carry ?? 0) +
      Number(!!caster?.battleEdge && !caster.magnitude) -
      (caster && !caster.magnitude ? snags(caster, 'power', true).length : 0),
    caster && !caster.magnitude ? w.power : 50,
  )
  if (caster && !caster.magnitude && !roll.ok && !blocked(caster))
    changes[w.caster] = { ...changes[w.caster], 'skills.power.advancement': true }
  w.resolved = f.round
  if (roll.ok) w.wins++
  else w.losses++
  lines.push(
    'Attacks · ' + hit + ' succeeded, ' + miss + ' failed',
    (caster && !caster.magnitude ? r.names[w.caster] + ' · Power' : 'Company Luck') +
      ' · ' +
      roll.text,
  )
  if (!t.result) for (const k of t.waiting) unit(next, k).spent = true
  for (const k of squad) {
    const s = r.pc[k]
    if (roll.ok && able(s)) changes[k] = { ...changes[k], battleEdge: true }
    if (!captureDue(w, s, k)) continue
    const current = { ...s, ...changes[k] }
    const { test, mode, net, plus } = capturePlan(current, roll.ok, m.captureRisk?.[k])
    const dice = await draw(diceCount(mode))
    const check = resolveTest(current, test, mode, dice, net)
    if (Object.keys(check.changes).length) changes[k] = { ...changes[k], ...check.changes }
    w.captures.push({ id: k, escaped: check.ok })
    if (!check.ok) unit(next, k).side = 'reserve'
    lines.push(
      [
        r.names[k],
        'Capture · Luck',
        mode === 'normal' ? 'Normal' : plus.join(' + '),
        dice.join(' / ') + ' vs 50% → ' + dice[check.kept],
        check.ok ? 'escaped capture' : 'captured',
        check.changes.stress ? '+1 stress' : '',
      ]
        .filter(Boolean)
        .join(' · '),
    )
  }
  return {
    approach,
    ...report(
      next,
      'Company · round ' + f.round,
      roll.ok ? 'Won · Edge on next test' : 'Lost',
      lines,
      changes,
    ),
  }
}

export const barriers = [
  'Wooden door',
  'Interior wall / barricade',
  'Exterior wall',
  'Brick or stone wall',
]
export const tools = ['Unarmed', 'Axe or maul', 'Mattock or pick']
export const needs = [
  [2, 1, 0],
  [3, 2, 1],
  [-1, 3, 2],
  [-1, -1, 3],
]
export const materials = ['Wood', 'Stone', 'Thick stone', 'Metal']
export const engines = [
  'Light catapult / heavy ballista',
  'Trebuchet / ram / appalling sorcery',
  'Huge trebuchet / undermining / terrifying sorcery',
]
export const impacts = ['No impact', 'Smashing', 'Crushing', 'Shattering', 'Devastating']
export type Site = {
  name: string
  material: number
  weak: boolean
  destroyed: boolean
  day: number
  broken: boolean
  barrier: number
  successes: number
  breached: boolean
}
export type SiegeOrder = {
  kind: 'build' | 'break' | 'fire' | 'repair' | 'avoid'
  name: string
  barrier: number
  material: number
  tool: number
  engine: number
  id: string
  crew: string
  size: number
  avoidance?: 'luck' | 'escaped' | 'hit'
  risk: boolean
}
export function impact(material: number, weak: boolean, level: number) {
  const power = Math.min(4, level + Number(weak && level > 0))
  return { power, weak: weak || power > material, destroyed: power >= material + 2 }
}
export const sizes = ['Human', 'Heavy beast', 'Huge beast']
export function impactTargets(f: Fight, r: Roster) {
  return f.units
    .map((u) => u.id)
    .filter(
      (k) =>
        side(f, r, k) !== 'reserve' &&
        (r.pc[k] || r.npc[k]) &&
        !r.npc[k]?.retreated &&
        (r.pc[k] ?? r.npc[k]).damage < 5,
    )
}
// Siege impact specifies the injury by size. Ordinary armour and tough hides do not reduce it.
export function impactPlan(r: Roster, id: string, customSize = 0) {
  const s = r.pc[id],
    n = r.npc[id]
  if (!s && !n) throw Error('Choose an exposed target.')
  const custom = !!(n?.customName && n.customWeapons?.length)
  const size = custom ? customSize : n?.profile === 'elephant' ? 2 : n?.profile === 'bear' ? 1 : 0
  if (![0, 1, 2].includes(size)) throw Error('Choose the target size.')
  const severity = 5 - size
  const hit = s ? incoming(s, severity, true, undefined, true) : undefined
  const after = n ? Math.max(0, severity - ward(n)) : 0
  const next = hit ? hit.next : after ? Math.min(5, Math.max(n.damage + 1, after)) : n.damage
  const canAvoid = !heldFast(s ?? n) && (s ? able(s) : n.damage < 4)
  return { size, custom, next, hit, canAvoid }
}
export async function siege(f: Fight, r: Roster, m: SiegeOrder, draw: Draw): Promise<Result> {
  let approach: Live['approach']
  const result = (...args: Parameters<typeof report>) => ({ ...report(...args), approach })
  const next = structuredClone(f)
  if (m.kind === 'build') {
    if (!m.name.trim() || !materials[m.material] || !barriers[m.barrier])
      throw Error('Name the position and choose its construction.')
    next.site = {
      name: m.name.trim().slice(0, 80),
      material: m.material,
      weak: false,
      destroyed: false,
      day: 0,
      broken: false,
      barrier: m.barrier,
      successes: 0,
      breached: false,
    }
    return result(next, next.site.name, 'Position recorded')
  }
  const b = next.site
  if (!b) throw Error('Set a siege target first.')
  const s = r.pc[m.id],
    changes: Result['changes'] = {},
    lines: string[] = []
  const test = async (skill: 'command' | 'craft' | 'strength' | 'agility', actor: Live) => {
    if (!able(actor) || heldFast(actor)) throw Error('Choose an able soldier.')
    approach = actor.approach
    if (approach) lines.push('Previous approach · ' + (approach.carry > 0 ? 'Edge' : 'Snag'))
    const net = (approach?.carry ?? 0) + Number(actor.battleEdge) - snags(actor, skill).length
    const mode: Mode = net < 0 ? 'snag' : net > 0 && m.risk && actor.stress < 4 ? 'edge' : 'normal'
    const dice = await draw(mode === 'normal' ? 1 : 2)
    const t = resolveTest(
      actor,
      { id: 'siege', skill, name: 'Siege', rating: actor.skills[skill].rating, detail: '' },
      mode,
      dice,
    )
    changes[m.id] = t.changes
    lines.push(r.names[m.id] + ' · ' + skill + ' ' + dice.join(' / ') + ' · ' + t.outcome)
    return grade(dice[t.kept], actor.skills[skill].rating)
  }
  if (m.kind === 'repair') {
    if (!b.broken) throw Error('Engine is intact.')
    b.broken = false
    return result(next, b.name, 'Engine replaced')
  }
  if (m.kind === 'break') {
    const needed = needs[b.barrier][m.tool]
    if (!s || !able(s) || heldFast(s) || !Number.isInteger(needed) || needed < 0 || b.breached)
      throw Error('Choose a soldier and a tool capable of breaking this barrier.')
    if (needed) {
      const g = await test('strength', s)
      b.successes += g === 3 ? 2 : g === 2 ? 1 : 0
    }
    b.breached = b.successes >= needed
    return result(
      next,
      barriers[b.barrier],
      b.breached ? 'Breached' : b.successes + ' / ' + needed,
      lines,
      changes,
    )
  }
  if (m.kind === 'avoid') {
    if (!impactTargets(f, r).includes(m.id)) throw Error('Choose an exposed target on the field.')
    const plan = impactPlan(r, m.id, m.size)
    if (plan.size !== m.size) throw Error('The target size changed. Review the impact.')
    lines.push(sizes[plan.size] + ' · ' + damage[plan.next] + ' on impact')
    let avoided = false
    if (!plan.canAvoid) lines.push('Unable to move out of the way.')
    else if (s) avoided = (await test('agility', s)) >= 2
    else if (m.avoidance === 'escaped' || m.avoidance === 'hit') {
      avoided = m.avoidance === 'escaped'
      lines.push('GM ruling · ' + (avoided ? 'Avoided' : 'Hit'))
    } else {
      if (m.avoidance && m.avoidance !== 'luck') throw Error('Choose NPC avoidance.')
      const [die] = await draw(1)
      avoided = grade(die, 50) >= 2
      lines.push('NPC Luck · ' + die + ' vs 50%')
    }
    if (!avoided) {
      if (s && plan.hit) {
        if (plan.hit.after)
          changes[m.id] = interrupt(s, { ...changes[m.id], ...plan.hit.changes }, plan.next >= 4)
      } else if (plan.next !== r.npc[m.id].damage) changes[m.id] = { damage: plan.next }
      resolveFalls(next, r, changes, lines)
    }
    return result(
      next,
      'Impact · ' + r.names[m.id],
      avoided ? 'Avoided' : damage[plan.next],
      lines,
      changes,
    )
  }
  if (b.broken || b.destroyed || !engines[m.engine])
    throw Error('Choose a working engine and a standing target.')
  let g: number
  if (m.crew === 'soldier') {
    if (!s) throw Error('Choose a captain.')
    g = await test(s.skills.command.rating < s.skills.craft.rating ? 'command' : 'craft', s)
  } else {
    const [n] = await draw(1)
    g = m.crew === 'enemy' ? 3 - grade(n, 50) : grade(n, 50)
    lines.push(m.crew + ' captain · Luck ' + n)
  }
  b.day++
  b.broken = g === 0
  const hit = impact(b.material, b.weak, g >= 2 ? m.engine + g - 1 : 0)
  b.weak = hit.weak
  b.destroyed = hit.destroyed
  return result(
    next,
    b.name + ' · day ' + b.day,
    b.broken ? 'Engine breaks' : impacts[hit.power],
    [...lines, b.destroyed ? 'Destroyed' : b.weak ? 'Weakened' : 'Standing'],
    changes,
  )
}
