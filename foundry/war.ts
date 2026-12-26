import { requireOpening } from './anchors'
import { endBoost, heldFast, ward } from './arcana'
import {
  able,
  sheetPlan,
  rollOptions,
  testBlock,
  diceCount,
  blocked,
  damage,
  grade,
  incoming,
  noDodge,
  resolveTest,
  canRetry,
  type Test,
  snags,
  type Mode,
  type Live,
} from './play'
import { inventory } from './service'
import { nextDay } from './campaign'
import { castingBlock, interrupt } from './sorcery'
import { brief, side } from './objectives'
import { profiles, type Profile } from './enemies'
import {
  start,
  pressure,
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
  type Unit,
  type Fight,
  type Roster,
  type Result,
} from './skirmish'

export type Draw = (
  count: number,
  faces?: number,
  request?: { pc?: string; label: string; gm?: boolean },
) => Promise<number[]>
type Retry = (dice: number[], pc: string, label: string) => Promise<boolean>
async function skillDice(
  draw: Draw,
  retry: Retry,
  actor: Live,
  pc: string,
  test: Test,
  mode: Mode,
  label: string,
) {
  const dice = await draw(diceCount(mode), 100, { pc, label })
  if (!canRetry(actor, test, mode, dice) || !(await retry(dice, pc, label))) return { dice }
  return { first: dice, dice: await draw(dice.length, 100, { pc, label: 'Stubborn · ' + label }) }
}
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
export { pressure } from './skirmish'
export type Tally = Record<string, 'hit' | 'miss' | 'both'>
export function battleOdds(f: Fight, r: Roster, choices: Tally = {}) {
  const w = f.war!
  const squad = soldiers(f, r)
  const mixed: string[] = [],
    pending: string[] = []
  let hit = 0,
    miss = 0
  // Follow-up attacks affect the objective individually. The round counts soldiers.
  for (const k of Object.keys(r.pc)) {
    const u = unit(f, k)
    if (!u.attackResult) continue
    let count
    if (u.attackResult === 'mixed') {
      mixed.push(k)
      count = u.tally ?? choices[k]
      if (!['hit', 'miss', 'both'].includes(count)) pending.push(k)
    } else count = u.attackResult
    if (count === 'hit' || count === 'both') hit++
    if (count === 'miss' || count === 'both') miss++
  }
  const net = Number(hit > 0 && hit >= miss) + w.training + w.support
  const finalNet = !w.wins ? -1 : w.wins >= w.losses ? 1 : 0
  return {
    hit,
    miss,
    net,
    finalNet,
    squad,
    mixed,
    pending,
    remaining: squad.filter((k) => pressure(f, r, k)),
  }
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
  | { kind: 'assault'; id: string; profile: Profile; dodge: boolean; risk: boolean; pay?: boolean }
  | { kind: 'roll'; tally?: Tally; captureRisk?: Record<string, boolean> }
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
const companyRoll = async (draw: Draw, net: number, rating = 50, pc?: string) => {
  const dice = await draw(net ? 2 : 1, 100, {
    pc,
    label:
      (pc ? 'Company Power' : 'Company Luck') +
      ' · ' +
      rating +
      '%' +
      (net > 0 ? ' · Edge' : net < 0 ? ' · Snag' : ''),
  })
  const die = dice.reduce((a, b) => ((grade(b, rating) - grade(a, rating)) * net > 0 ? b : a))
  return {
    die,
    dice,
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
export async function battle(
  f: Fight,
  r: Roster,
  m: WarOrder,
  draw: Draw,
  retry: Retry = async () => false,
): Promise<Result> {
  const next = structuredClone(f),
    w = (next.war ??= war()),
    t = turn(f, r),
    changes: Result['changes'] = {},
    lines: string[] = []
  if (!t.result) requireOpening(f, r)
  if (ambushing(f) && !t.result) throw Error('Finish the ambush first.')
  if (m.kind === 'casualty') {
    if (!w.final || !r.npc[m.id] || w.lossesNpc.includes(m.id))
      throw Error('Choose an unchecked NPC after the final roll.')
    const [n] = await draw(1, 100, { label: 'NPC casualty · ' + r.names[m.id] }),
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
    if (
      ![m.training, m.support].every((x) => [-1, 0, 1].includes(x)) ||
      typeof m.outnumbered !== 'boolean' ||
      !soldiers(f, r).length
    )
      throw Error('Choose Company soldiers and battle conditions.')
    Object.assign(w, { training: m.training, support: m.support, outnumbered: m.outnumbered })
    return report(
      next,
      'Major battle',
      w.outnumbered ? 'Two attacks per soldier' : 'One attack per soldier',
    )
  }
  if (!f.war) throw Error('Start a major battle first.')
  const { hit, miss, net, finalNet, squad, remaining, mixed, pending } = battleOdds(
    f,
    r,
    m.kind === 'roll' ? m.tally : undefined,
  )
  if (m.kind === 'final') {
    if (
      !t.result ||
      (w.resolved !== f.round &&
        !(brief(f).rule === 'rounds' && w.resolved === f.round - 1 && f.round > f.goal))
    )
      throw Error('Resolve the objective and the last Company round first.')
    const roll = await companyRoll(draw, finalNet),
      result = casualties(roll.die)
    const reason = result.won
      ? ''
      : reasons[(await draw(1, 10, { label: 'Reason for defeat' }))[0] - 1]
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
    // Support replaces an attack, including when it uses an extra action.
    u.careful = u.nimble = false
    changes[m.id] = interrupt(s, {
      ...endBoost(s),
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
    const action = {
      ...move,
      pc: m.id,
      foe: id,
      action: m.dodge ? 'defend' : 'take',
      edge: m.risk,
      pay: !!m.pay,
    }
    const p = preview(trial, rr, action)
    if (p.errors.length) throw Error(p.errors.join(' '))
    const { dice, first } = p.test
      ? await skillDice(draw, retry, r.pc[m.id], m.id, p.test, p.mode, 'Army defence · ' + p.mode)
      : { dice: [], first: undefined }
    const result = resolve(trial, rr, action, dice, false, first)
    result.fight.units.pop()
    return result
  }
  if (
    m.kind !== 'roll' ||
    (!t.result && (!['Enemies', 'Round over'].includes(t.phase) || remaining.length))
  )
    throw Error('Finish soldier actions and resolve incoming attacks first.')
  if (pending.length) throw Error('Review the mixed attack results before rolling for the Company.')
  for (const k of mixed) {
    const u = unit(next, k)
    u.tally ??= m.tally?.[k]
    lines.push(r.names[k] + ' · Mixed attacks · GM counts ' + u.tally)
  }
  const caster = r.pc[w.caster]
  const approach = caster && !caster.magnitude ? caster.approach : undefined
  if (approach) lines.push('Previous approach · ' + (approach.carry > 0 ? 'Edge' : 'Snag'))
  if (caster?.battleEdge && !caster.magnitude) changes[w.caster] = { battleEdge: false }
  const companyNet =
    net +
    (approach?.carry ?? 0) +
    Number(!!caster?.battleEdge && !caster.magnitude) -
    (caster && !caster.magnitude ? snags(caster, 'power', true).length : 0)
  const supported = caster && !caster.magnitude
  const rollRound = () =>
    companyRoll(draw, companyNet, supported ? w.power : 50, supported ? w.caster : undefined)
  let roll = await rollRound()
  if (supported && !roll.ok && !blocked(caster))
    changes[w.caster] = { ...changes[w.caster], 'skills.power.advancement': true }
  // The Company modifier is automatic. It is not a soldier risking stress for an Edge.
  if (
    supported &&
    !roll.ok &&
    canRetry(
      caster,
      { id: 'support', name: 'Company Power', detail: '', skill: 'power', rating: w.power },
      companyNet < 0 ? 'snag' : companyNet > 0 ? 'free' : 'normal',
      roll.dice,
    ) &&
    (await retry(roll.dice, w.caster, 'Company Power'))
  ) {
    changes[w.caster] = { ...changes[w.caster], stress: caster.stress + 1 }
    lines.push('Stubborn · ' + roll.text + ' failed · +1 stress')
    roll = await rollRound()
  }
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
    const dice = await draw(diceCount(mode), 100, {
      pc: k,
      label: 'Avoid capture · Luck · ' + mode,
    })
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
  'Small catapult / heavy ballista throwing stones',
  'Trebuchet / heavy catapult / battering ram / borer',
  'Huge trebuchet',
]
export const alternatives = ['A week of undermining', 'Appalling sorcery', 'Terrifying sorcery']
export const impacts = ['No impact', 'Smashing', 'Crushing', 'Shattering', 'Devastating']
type Position = {
  name: string
  material: number
  weak: boolean
  destroyed: boolean
  barrier: number
  successes: number
  breached: boolean
  lastTool?: number
}
type Engine = { name: string; day: number; broken: boolean }
export type Site = Position & {
  day: number
  broken: boolean // Original unnamed engine on older saves
  others?: Position[]
  artillery?: Engine[]
  advanced?: string[]
}
export const defaultEngine = 'Engine 1'
export function artillery(b: Site): Engine[] {
  return b.artillery ?? [{ name: defaultEngine, day: b.day, broken: b.broken }]
}
export function siegeEngine(b: Site, name = defaultEngine) {
  const label = name.trim()
  if (!label || label.length > 60) throw Error('Name the siege engine.')
  return (
    artillery(b).find((x) => x.name.toLowerCase() === label.toLowerCase()) ?? {
      name: label,
      day: 0,
      broken: false,
    }
  )
}
function focusSite(b: Site, target: Position) {
  const { others = [], artillery: engines, advanced = [], day, broken, ...current } = b
  return {
    ...target,
    lastTool: target.lastTool ?? -1,
    day,
    broken,
    advanced,
    artillery: engines ?? artillery(b),
    others: [...others.filter((x) => x.name !== target.name), current],
  }
}
const toolNames = [
  [],
  ['axe', 'maul', 'battleaxe', 'battle axe', 'greataxe', 'great axe', 'wood axe'],
  ['mattock', 'pick', 'pickaxe', 'pick axe'],
]
export function carriedTool(s: Live | undefined, tool: number, u: Unit) {
  if (!s || !toolNames[tool]) return
  return inventory(s).find((i) => {
    const thrown = s.stock.length ? 0 : (u.thrown ?? []).filter((id) => id === i.id).length
    return (
      i.quantity > thrown &&
      !u.broken.includes(i.id) &&
      [i.id, i.name].some((name) =>
        toolNames[tool].includes(name.trim().toLowerCase().replaceAll('-', ' ')),
      )
    )
  })
}
export function captainSkill(s: Live) {
  return s.skills.command.rating < s.skills.craft.rating ? 'command' : 'craft'
}
export type SiegeOrder = {
  kind: 'build' | 'select' | 'break' | 'fire' | 'repair' | 'avoid' | 'impact'
  name: string
  barrier: number
  material: number
  tool: number
  supplied?: boolean
  keep?: number
  quick?: boolean
  engine: number
  engineName?: string
  day?: number
  fullDay?: boolean
  advance?: string[]
  source?: number
  result?: 'none' | 'success' | 'critical'
  week?: boolean
  id: string
  crew: string
  size: number
  avoidance?: 'luck' | 'escaped' | 'hit'
  risk: boolean
  pay?: boolean
  affected?: string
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
  // Getting clear of a siege shot is a dodge (pp. 9, 20).
  const injuryBlocksDodge = !!s && noDodge(s)
  const canAvoid = !injuryBlocksDodge && !heldFast(s ?? n) && (s ? able(s) : n.damage < 4)
  return { size, custom, next, hit, canAvoid, injuryBlocksDodge }
}
export async function siege(
  f: Fight,
  r: Roster,
  m: SiegeOrder,
  draw: Draw,
  retry: Retry = async () => false,
): Promise<Result> {
  let approach: Live['approach']
  if (!turn(f, r).result) requireOpening(f, r)
  const result = (...args: Parameters<typeof report>) => ({ ...report(...args), approach })
  const next = structuredClone(f)
  if (m.kind === 'build') {
    const name = m.name.trim()
    if (
      !name ||
      name.length > 80 ||
      !Number.isInteger(m.material) ||
      !materials[m.material] ||
      !Number.isInteger(m.barrier) ||
      !barriers[m.barrier]
    )
      throw Error('Name the position and choose its construction.')
    const old = next.site
    if (
      old &&
      [old, ...(old.others ?? [])].some((x) => x.name.toLowerCase() === name.toLowerCase())
    )
      throw Error('Choose a distinct name for each position.')
    const fresh = {
      name,
      material: m.material,
      weak: false,
      destroyed: false,
      barrier: m.barrier,
      successes: 0,
      breached: false,
      lastTool: -1,
    }
    next.site = old
      ? focusSite(old, fresh)
      : { ...fresh, day: 0, broken: false, others: [], artillery: [], advanced: [] }
    return result(next, next.site.name, 'Position recorded')
  }
  const b = next.site
  if (!b) throw Error('Set a siege target first.')
  if (m.kind === 'select') {
    const target = b.others?.find((x) => x.name === m.name)
    if (!target) throw Error('Choose another recorded position.')
    next.site = focusSite(b, target)
    return result(next, target.name, 'Position selected')
  }
  const s = r.pc[m.id],
    changes: Result['changes'] = {},
    lines: string[] = []
  const test = async (
    skill: 'command' | 'craft' | 'strength' | 'agility' | 'luck',
    actor: Live,
    id = m.id,
  ) => {
    if (skill !== 'luck' && (!able(actor) || heldFast(actor)))
      throw Error('Choose an able soldier.')
    if (skill !== 'luck') approach = actor.approach
    const { test, net, fixed, plus, minus } = sheetPlan(actor, {
      id: 'siege',
      skill,
      name: 'Siege',
      rating: skill === 'luck' ? 50 : actor.skills[skill].rating,
      detail: '',
    })
    const options = rollOptions(actor, net, fixed)
    const mode =
      m.pay && options.includes('pay')
        ? 'pay'
        : !m.risk && options.includes('normal')
          ? 'normal'
          : options[0]
    const reason = testBlock(actor, test, mode, net)
    if (reason) throw Error(reason)
    const { dice, first } = await skillDice(
      draw,
      retry,
      actor,
      id,
      test,
      mode,
      'Siege · ' + skill + ' ' + test.rating + '% · ' + mode,
    )
    const t = resolveTest(actor, test, mode, dice, net, first)
    if (first) lines.push('Stubborn · ' + first.join(' / ') + ' failed · +1 stress')
    if (Object.keys(t.changes).length) changes[id] = { ...changes[id], ...t.changes }
    if (plus.length) lines.push('Edge · ' + plus.join(', '))
    if (minus.length) lines.push('Snag · ' + minus.join(', '))
    lines.push(
      r.names[id] +
        ' · ' +
        skill +
        ' ' +
        dice.join(' / ') +
        ' vs ' +
        test.rating +
        '% · ' +
        t.outcome,
    )
    return grade(dice[t.kept], test.rating)
  }
  const soldier = (id: string) => {
    const actor = r.pc[id]
    if (!actor) throw Error('Choose a soldier.')
    const patch = changes[id]
    if (!patch) return actor
    const conditions = { ...actor.conditions }
    for (const key of ['Sick', 'Exhausted', 'Drunk'] as const) {
      const v = patch['conditions.' + key]
      if (typeof v === 'boolean') conditions[key] = v
    }
    return { ...actor, ...patch, conditions }
  }
  const npc = async (enemy: boolean) => {
    const label = (enemy ? 'Enemy · reverse' : 'Ally') + ' Luck'
    let g: number
    if (!m.affected && Object.keys(r.pc).length)
      throw Error('Choose the most affected soldier for NPC Luck.')
    if (m.affected) g = await test('luck', soldier(m.affected), m.affected)
    else {
      const [die] = await draw(1, 100, { label })
      lines.push('Luck · ' + die + ' vs 50%')
      g = grade(die, 50)
    }
    lines.push(label)
    return enemy ? 3 - g : g
  }
  if (m.kind === 'repair') {
    const engine = siegeEngine(b, m.engineName)
    if (!engine.broken) throw Error('Engine is intact.')
    b.artillery = artillery(b).map((x) => (x.name === engine.name ? { ...x, broken: false } : x))
    if (engine.name === defaultEngine) b.broken = false
    return result(next, engine.name, 'Working replacement confirmed')
  }
  if (m.kind === 'break') {
    const needed = needs[b.barrier][m.tool]
    if (
      !s ||
      !able(s) ||
      heldFast(s) ||
      !Number.isInteger(m.tool) ||
      !Number.isInteger(needed) ||
      needed < 0 ||
      b.breached
    )
      throw Error('Choose a soldier and a tool capable of breaking this barrier.')
    const item = carriedTool(s, m.tool, unit(f, m.id))
    if (m.tool && !item && m.supplied !== true)
      throw Error('Check the carried tool or confirm the GM supplied one.')
    lines.push(
      r.names[m.id] + ' · ' + (item?.name ?? tools[m.tool] + (m.tool ? ' · supplied' : '')),
    )
    if (!needed) lines.push('No test required.')
    else {
      if (b.successes && b.lastTool !== m.tool) {
        const keep = m.keep ?? -1
        if (!Number.isInteger(keep) || keep < 0 || keep > b.successes)
          throw Error('Review how many prior successes to keep after changing tools.')
        b.successes = keep
        lines.push('GM retained ' + keep + ' successes.')
      }
      if (b.successes < needed) {
        const g = await test('strength', s)
        if (g === 3) lines.push(m.quick ? 'Half the time' : 'Double progress')
        b.successes += g === 3 && !m.quick ? 2 : Number(g >= 2)
      }
    }
    b.lastTool = m.tool
    b.breached = b.successes >= needed
    return result(
      next,
      b.name + ' · ' + barriers[b.barrier],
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
    if (!plan.canAvoid)
      lines.push(
        plan.injuryBlocksDodge ? 'Injury prevents dodging.' : 'Unable to move out of the way.',
      )
    else if (s) avoided = (await test('agility', s)) >= 2
    else if (m.avoidance === 'escaped' || m.avoidance === 'hit') {
      avoided = m.avoidance === 'escaped'
      lines.push('GM ruling · ' + (avoided ? 'Avoided' : 'Hit'))
    } else {
      if (m.avoidance && m.avoidance !== 'luck') throw Error('Choose NPC avoidance.')
      if (side(f, r, m.id) === 'neutral')
        throw Error('The GM decides whether a neutral NPC avoided the impact.')
      avoided = (await npc(side(f, r, m.id) === 'opposition')) >= 2
    }
    if (!avoided) {
      if (s && plan.hit) {
        if (plan.hit.after) changes[m.id] = interrupt(s, { ...changes[m.id], ...plan.hit.changes })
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
  if (b.destroyed) throw Error('Choose a standing target.')
  let level: number
  let title = b.name
  let broken = false
  if (m.kind === 'impact') {
    // Only record the outcome already adjudicated at the table. No extra spell or mining test.
    const source = m.source ?? -1
    if (
      !Number.isInteger(source) ||
      !alternatives[source] ||
      !m.result ||
      !['none', 'success', 'critical'].includes(m.result)
    )
      throw Error('Choose the source and its agreed result.')
    if (source === 0 && m.week !== true) throw Error('Confirm a full week of undermining.')
    lines.push(alternatives[source] + ' · ' + m.result)
    level = m.result === 'none' ? 0 : (source === 1 ? 2 : 3) + Number(m.result === 'critical')
  } else {
    if (
      m.kind !== 'fire' ||
      !Number.isInteger(m.engine) ||
      !engines[m.engine] ||
      !['soldier', 'ally', 'enemy'].includes(m.crew)
    )
      throw Error('Choose an engine and a captain.')
    const engine = siegeEngine(b, m.engineName)
    const day = m.day ?? 0
    if (engine.broken) throw Error('Confirm a working replacement first.')
    if (
      m.fullDay !== true ||
      !Number.isSafeInteger(day) ||
      day < 1 ||
      day < b.day ||
      day > b.day + 1
    )
      throw Error('Confirm a full day of work by the team on the current or next siege day.')
    if (day <= engine.day) throw Error('This engine has already tested today.')
    const advanced = day === b.day ? (b.advanced ?? []) : []
    for (const id of m.advance ?? []) {
      if (advanced.includes(id)) throw Error('This soldier already advanced today.')
      if (!r.pc[id] || r.pc[id].damage >= 4) throw Error('Check the soldiers advancing a day.')
      changes[id] = nextDay(r.pc[id])
      advanced.push(id)
      lines.push(r.names[id] + ' · New day in Care')
    }
    lines.push(engine.name + ' · ' + engines[m.engine])
    const captain = m.crew === 'soldier' ? soldier(m.id) : null
    const g = captain ? await test(captainSkill(captain), captain) : await npc(m.crew === 'enemy')
    broken = g === 0
    b.artillery = [
      ...artillery(b).filter((x) => x.name !== engine.name),
      { name: engine.name, day, broken },
    ]
    if (engine.name === defaultEngine) b.broken = broken
    b.day = day
    b.advanced = advanced
    title += ' · day ' + day
    level = g >= 2 ? m.engine + g - 1 : 0
  }
  const hit = impact(b.material, b.weak, level)
  if (b.weak && level > 0) lines.push('Weakened · +1 impact step')
  b.weak = hit.weak
  b.destroyed = hit.destroyed
  return result(
    next,
    title,
    broken ? 'Engine breaks' : impacts[hit.power],
    [...lines, b.destroyed ? 'Destroyed' : b.weak ? 'Weakened' : 'Standing'],
    changes,
  )
}
