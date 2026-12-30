import { fireIntent, sustainedFire } from './fire'
import { alterSpell } from './alterations'
import {
  increases,
  dayLabel,
  anchorWork,
  recordWork,
  markAnchor,
  requireOpening,
  knowsSpell,
  canContribute,
  type Work,
} from './anchors'
import { failedTrauma, traumas } from './campaign'
import { spells, rituals, focusRituals, spellIssue } from '../src/rules/spells'
import {
  able,
  activeInjuries,
  rollOptions,
  rollModifiers,
  canRetry,
  diceCount,
  grade,
  sheetPlan,
  snags,
  stresses,
  resolveTest,
  type Live,
  type Mode,
} from './play'
import {
  strengthLocked,
  gifted,
  flawsOf,
  spellsOf,
  addFlaw,
  relieveStress,
  carriedAmmo,
  count,
  weaponKey,
} from './service'
import {
  basic,
  beginFocus,
  remainingQuestions,
  describeSpell,
  capacities,
  publicChoices,
  magicTest,
  resolveMagic,
  plan,
  interrupt,
  type Request,
  type Bonus,
  type Choices,
  type Patch,
} from './sorcery'
import {
  endBoost,
  dampened,
  exposure,
  absorb,
  crumble,
  effectsOf,
  enchant,
  guidedShot,
  heldFast,
  keenness,
  seconds,
  tick,
  distanceYards,
  sick,
  spellReduction,
  mysticFields,
  type Effect,
} from './arcana'
import { out, type Enemy } from './enemies'
import {
  turn,
  captor,
  captive,
  unit,
  losesAction,
  skip,
  spellWound,
  applyBlast,
  spellAreas,
  resolveFalls,
  type Fight,
  type Roster,
  type Result,
} from './skirmish'
import { type Draw, report, impact, impacts } from './war'
import { active, hostile, side } from './objectives'

export type Cast = {
  action:
    | 'cast'
    | 'prepare'
    | 'release'
    | 'stop'
    | 'permanent'
    | 'improve'
    | 'work'
    | 'skipTrigger'
    | 'classify'
    | 'clearBlend'
    | 'end'
    | 'focus'
    | 'expire'
    | 'sustain'
    | 'study'
    | 'guilt'
    | 'prophecy'
    | 'spirit'
    | 'feed'
    | 'recover'
    | 'abjure'
    | 'veil'
    | 'sever'
    | 'field'
    | 'slots'
    | 'refill'
    | 'forfeit'
    | 'trigger'
    | 'item'
    | 'finding'
    | 'resist'
  id: string
  choices: Choices
  index?: number
  work?: Work
  shares?: number[]
  bonus?: Record<string, number>
  amount?: number
  value?: string
  slots?: string[]
  casting?: string
  studyException?: boolean
  legacyTargets?: string[]
  risk?: boolean
  target?: string
  skill?: string
}
export type Field = {
  encounter?: string
  f: Fight
  r: Roster
  distances: Record<string, number>
  combat: boolean
}
export type ArcaneView = Field & { self: string; gm: boolean; run: (m: Cast) => Promise<void> }
type Changes = Result['changes']
export { gifted }
export const canMaintain = (a: Live | Enemy) =>
  !heldFast(a) && a.field !== 'dead' && ('profile' in a ? !out(a) : able(a))

// Deliberate activation depends on the wielder, even if the maker has died.
export function itemBlock(user?: Live) {
  if (!user || !able(user)) return 'Choose a user able to act.'
  if (heldFast(user)) return 'Held by magic. The user cannot act.'
  if (user.field === 'dead') return 'A magic item cannot be used in a dead field.'
  if (user.stress >= 2) return 'Choose a user who can take 1 stress.'
}
export function readingBlock(s: Live) {
  if (flawsOf(s).some((f) => f.name === 'Illiterate')) return 'Illiterate · cannot read a grimoire.'
  if (activeInjuries(s).includes('Head'))
    return 'Maimed head · cannot read a grimoire until healed.'
}
export function learning(s: Live, sp: string, source: string, exception = false) {
  const whyBlocked = readingBlock(s)
  if (whyBlocked && ['Both', 'Grimoire'].includes(source) && !exception) throw Error(whyBlocked)
  const magic = spells.find((x) => x.id === sp)
  if (!magic) throw Error('Choose a spell.')
  const why = spellIssue(magic, spellsOf(s))
  if (why) throw Error(why)
  if (!gifted(s) || s.severed) throw Error('Requires a sorcerer or initiate.')
  return {
    duration: (source === 'Experiment'
      ? ['1 year', '6 months', '3 months', '1 month', '2 weeks']
      : ['1 month', '15 days', '7 days', '3 days', '1 day'])[s.magnitude],
    skill: s.skills.lore.rating <= s.skills.power.rating ? ('lore' as const) : ('power' as const),
    edge: source === 'Both',
  }
}
export const helperPoints = (n: number) => (n >= 5 ? 3 : n >= 2 ? 2 : n)
export function assisted(r: Roster, self: string, c: Choices) {
  const ids = c.assistants ?? []
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length)
    throw Error('Choose distinct helpers.')
  let bonus = 0
  for (const id of ids) {
    const s = r.pc[id]
    if (
      !s ||
      id === self ||
      s.severed ||
      s.veiled ||
      s.field === 'dead' ||
      !gifted(s) ||
      heldFast(s) ||
      !able(s) ||
      s.stress >= 4
    )
      throw Error('Choose other able sorcerers who can risk stress.')
    bonus += s.magnitude
  }
  return { ...c, helpers: helperPoints(ids.length), assistanceBonus: bonus }
}
export function onField(field: Field, id: string) {
  return (
    Object.hasOwn(field.r.names, id) && (!field.combat || side(field.f, field.r, id) !== 'reserve')
  )
}
// The most affected soldier rolls for each exposed NPC (pp. 3, 48).
// Outside combat or for a neutral target, the table identifies the relationship.
export function fireResponse(field: Field, self: string, id: string, c: Choices) {
  const { r, f, combat } = field
  const people = Object.keys(r.pc).filter((k) => able(r.pc[k]) && onField(field, k))
  const choice = c.fireLuck?.[id]
  const pc = choice?.pc || (people.includes(self) ? self : people[0])
  const assigned = combat && active(side(f, r, id)) && (!pc || active(side(f, r, pc)))
  const enemy = assigned
    ? pc
      ? hostile(f, r, pc, id)
      : side(f, r, id) === 'opposition'
    : (choice?.enemy ?? true)
  return { people, pc, assigned, enemy, risk: choice?.risk === true }
}

export const spellLuckPlan = (s: Live, id: 'fire-luck' | 'errancy') =>
  sheetPlan(s, {
    id,
    name: id === 'errancy' ? 'Errancy' : 'Fire Talent',
    skill: 'luck',
    rating: 50,
    detail: '',
  })

// p. 38. Save stable actor references, since a preparation can be released
// with different combatant IDs. The GM sets one allocation for the selection.
export function exemptions(
  r: Roster,
  ids: string[],
  target: string,
  c: Choices,
  stored = false,
  deferred = false,
) {
  const { actors = [], objects = '', site = '' } = c.exemptions ?? {}
  const points = c.spend.exempt ?? 0
  const skip = new Set<string>()
  if (
    !Array.isArray(actors) ||
    actors.some((x) => typeof x !== 'string' || !x) ||
    new Set(actors).size !== actors.length ||
    typeof objects !== 'string' ||
    objects.length > 160 ||
    typeof site !== 'string'
  )
    throw Error('Check the selected exemptions.')
  if (!actors.length && !objects.trim() && !site && !points)
    return { skip, site: false, summary: '' }
  if (!target.includes('radius') || !Number.isInteger(points) || points < 1)
    throw Error('An area exemption needs a positive allocation of augmentation points.')
  const names = actors.map((ref) => {
    const id = Object.keys(r.names).find((k) => key(r, k) === ref)
    if (!stored && (!id || (!deferred && !ids.includes(id))))
      throw Error('Choose exemptions from the current area.')
    if (id && ids.includes(id)) skip.add(id)
    return id ? r.names[id] : 'Previously selected actor outside roster'
  })
  if (site && !stored && site !== c.structure) throw Error('Check the exempt siege position.')
  if (site) names.push(site)
  if (objects.trim()) names.push(objects.trim())
  if (!names.length) throw Error('Identify the exempt characters or objects.')
  return {
    skip,
    site: !!site && site === c.structure,
    summary:
      'Exempt · ' +
      names.join(', ') +
      ' · ' +
      points +
      ' augmentation point' +
      (points === 1 ? '' : 's') +
      ' · GM review',
  }
}

export function spellArea(
  field: Field,
  self: string,
  reach: string,
  target: string,
  c: Choices,
  base = '',
  anchored = false,
) {
  const { r, distances, combat, f } = field
  const rad = target.includes('radius') ? distanceYards(target) : 0
  if (c.structure) {
    const site = f.site
    if (
      !combat ||
      base !== 'Blast' ||
      c.target ||
      !site ||
      site.destroyed ||
      c.structure !== site.name
    )
      throw Error('Choose a standing siege position for Blast.')
    const d = c.distance
    if (typeof d !== 'number' || !Number.isFinite(d) || d < 0)
      throw Error('Enter the measured distance to the structure.')
    if (d > distanceYards(reach)) throw Error('Outside spell range.')
    // The position has no token. Include other victims only by explicit area selection.
    const ids = rad ? [...new Set(c.targets ?? [])] : []
    if (ids.some((id) => !onField(field, id)))
      throw Error('Choose area targets on the field, outside reserve.')
    return { center: '', d, ids }
  }
  const center = ['Self', 'None'].includes(reach) ? self : c.target || self
  if (!Object.hasOwn(r.names, center)) throw Error('Choose a target.')
  if (!onField(field, center)) throw Error('A combatant in reserve cannot be a target or centre.')
  const d =
    combat && !(anchored && c.distance !== undefined)
      ? distances[self + ':' + center]
      : (c.distance ?? 0)
  if (!Number.isFinite(d) || d < 0) throw Error('Check distance.')
  if (!['Self', 'None', 'Touch'].includes(reach) && d > distanceYards(reach))
    throw Error('Outside spell range.')
  if (combat && reach === 'Touch' && d > 1.5) throw Error('Move into touching distance.')
  const ids = rad
    ? combat
      ? Object.keys(r.names).filter((k) => onField(field, k) && distances[center + ':' + k] <= rad)
      : [center, ...(c.targets ?? [])]
    : [center]
  if (ids.some((k) => !Object.hasOwn(r.names, k))) throw Error('Unknown area target.')
  return { center, d, ids: [...new Set(ids)] }
}
export function npcBudget(n: Enemy, index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= 4 + (n.magnitude ?? 0))
    throw Error('Invalid spell slot.')
  const ready = index < 2 + (n.magnitude ?? 0)
  return {
    ready,
    points:
      (ready ? 3 : 6) +
      2 * (n.magnitude ?? 0) +
      (n.field === 'enhancing' ? 1 : ['impeding', 'unstable'].includes(n.field ?? '') ? -1 : 0),
  }
}
export function npcPlan(n: Enemy, index: number, c: Choices) {
  const sp = spells.find((x) => x.id === n.slots?.[index])
  if (!sp) throw Error('Choose a configured spell.')
  const base = sp.name.split(' (')[0],
    { points, ready } = npcBudget(n, index)
  const fields = capacities(sp, base, rituals.includes(base), n.magnitude)
  for (const k of ['anchor', 'blend', 'faster']) delete fields[k]
  let used = 0
  const effects: Record<string, string> = {}
  for (const [k, v] of Object.entries(c.spend)) {
    const opt = fields[k]?.options[v]
    if (!opt) throw Error('Unknown spell option.')
    if (v) effects[k] = opt.value
    used += opt.cost
  }
  const reach = effects.range || sp.range,
    target = effects.area ? effects.area + ' radius' : sp.target,
    duration = effects.flash ? 'Instant' : effects.duration || sp.duration
  const details = [reach, target, duration, ...Object.values(effects)].join(' · ')
  return {
    sp,
    base,
    used,
    fields,
    effects,
    reach,
    target,
    duration,
    details,
    casting: ready ? '1 action' : '10 minutes',
    points,
    ready,
  }
}

const actor = (r: Roster, k: string): Live | Enemy => r.pc[k] ?? r.npc[k]
const key = (r: Roster, k: string) => r.refs?.[k] ?? k
const focus = (a: Live | Enemy) => ('profile' in a ? a.magicFocus : a.focus.id)
const patch = (changes: Changes, k: string, values: Patch & Partial<Enemy>) =>
  Object.assign((changes[k] ??= {}), values)
const after = (r: Roster, changes: Changes, k: string): Live | Enemy => ({
  ...actor(r, k),
  ...changes[k],
})
export function fixedCastings(r: Roster, k: string) {
  return Object.keys(r.names).flatMap((target) =>
    effectsOf(actor(r, target)).flatMap((effect, index) =>
      effect.seconds > 0 && effect.source === key(r, k) ? [{ target, index, effect }] : [],
    ),
  )
}
function endFocus(r: Roster, k: string, changes: Changes) {
  const s = r.pc[k]
  if (s) patch(changes, k, interrupt(s, changes[k]))
  else patch(changes, k, { magicFocus: '' })
}
function dropEffect(r: Roster, k: string, e: Effect, changes: Changes) {
  if (e.duration === 'Concentration') {
    const owner = Object.keys(r.names).find((x) => key(r, x) === e.source)
    if (owner && focus(actor(r, owner)) === e.id) endFocus(r, owner, changes)
  }
  patch(changes, k, {
    effects: effectsOf(after(r, changes, k)).filter((x) => x !== e),
  })
}
// The selected recipient is the point of contact, not the scope of Dispel.
// Never merge older effects by spell name or by caster alone.
function castingMembers(r: Roster, target: string, selected: Effect) {
  if (!selected.casting) return [{ id: target, effect: selected }]
  return Object.keys(r.names).flatMap((id) =>
    effectsOf(actor(r, id))
      .filter(
        (e) =>
          e.source === selected.source && e.id === selected.id && e.casting === selected.casting,
      )
      .map((effect) => ({ id, effect })),
  )
}
// Reconcile both ends of links before capturing undo. Preserve effects from off-scene casters.
export function settle(r: Roster, changes: Changes) {
  const refs = new Map(Object.keys(r.names).map((k) => [key(r, k), k]))
  for (const [id, p] of Object.entries(changes)) {
    const target = actor(r, id)
    if (p.stock && p.effects && !guidedShot(p)) {
      const shot = guidedShot(target)
      const owner = shot && refs.get(shot.source)
      if (owner && focus(after(r, changes, owner)) === 'force') endFocus(r, owner, changes)
    }
    // A real hit or stress ends all targets of a charm, including the caster's focus.
    if ((p.damage ?? 0) <= target.damage && (!r.pc[id] || (p.stress ?? 0) <= r.pc[id].stress))
      continue
    for (const e of effectsOf(target))
      if (['charm', 'compulsion'].includes(e.id)) {
        const owner = refs.get(e.source)
        if (owner && focus(after(r, changes, owner)) === e.id) endFocus(r, owner, changes)
      }
  }
  for (const k of Object.keys(r.names)) {
    const s = r.pc[k],
      orig = actor(r, k)
    const all = effectsOf(after(r, changes, k))
    const kept = all.filter((e) => {
      const caster = refs.get(e.source)
      return e.duration !== 'Concentration' || !caster || focus(after(r, changes, caster)) === e.id
    })
    if (kept.length !== all.length) patch(changes, k, { effects: kept })
    if (r.npc[k] && Number(changes[k]?.damage) > orig.damage) {
      if (r.npc[k].magicFocus) patch(changes, k, { magicFocus: '' })
      if (enchant(orig, 'protection'))
        patch(changes, k, {
          effects: kept
            .map((e) => (e.id === 'protection' ? { ...e, amount: e.amount - 1 } : e))
            .filter((e) => e.id !== 'protection' || e.amount > 0),
        })
    }
    if (
      changes[k] &&
      after(r, changes, k).fireFocus &&
      focus(after(r, changes, k)) !== 'fire-talent'
    )
      patch(changes, k, { fireFocus: '' })
    if (!s || !changes[k]) continue
    const gone = effectsOf(orig).filter(
      (e) =>
        !kept.some(
          (x) =>
            x.id === e.id && x.source === e.source && x.item === e.item && x.casting === e.casting,
        ),
    )
    if (gone.length) patch(changes, k, crumble(s, gone, changes[k].stock))
    absorb(s, changes[k])
  }
  return changes
}
function spend(f: Fight, r: Roster, k: string) {
  const u = unit(f, k),
    t = turn(f, r)
  if (
    !active(side(f, r, k)) ||
    captor(f, r, k) ||
    captive(f, r, k) ||
    (t.reacting && t.volley) ||
    u.follow ||
    (r.pc[k]
      ? t.reacting || !t.pcs.includes(k) || losesAction(r.pc[k], u)
      : !t.reacting || !t.targets.includes(k))
  )
    throw Error('Choose an available action on this caster’s turn.')
  f.opening ||= 'checked'
  if (f.bonus === k) f.bonus = ''
  else u.spent = true
  if (f.pending === k) f.pending = ''
  u.careful = u.nimble = false
}
// p. 58, indexed by 2d10 minus two.
export const taint = [
  'Deathwish',
  'Deathwish',
  'Ailing',
  'Bloodless',
  'Nervous',
  'Driven',
  'Sour',
  'Arrogant',
  'Vindictive',
  'Cavalier',
  'Obsessive',
  'Phobia',
  'Unhinged',
  'Hideous',
  'Shy',
  'Fearful',
  'Bad Sight',
  'Hateful',
  'Weakened',
]
export async function weave(
  field: Field & {
    chooseErrancy?: (name: string, edges: string[], pc: string) => Promise<boolean>
    confirmArea?: (text: string) => Promise<void>
    responsePay?: (pc: string, label: string) => Promise<boolean>
    responseRisk?: (pc: string, label: string) => Promise<boolean>
    chooseTaint?: () => Promise<string>
  },
  k: string,
  m: Cast,
  draw: Draw,
  save: () => Promise<boolean> = async () => false,
  gm = true,
  retry: (dice: number[], pc: string, label: string) => Promise<boolean> = async () => false,
  allocate?: (s: Live, req: Request, kept: number) => Promise<Bonus>,
): Promise<Result> {
  const { r, combat } = field,
    f = structuredClone(field.f),
    s = r.pc[k],
    n = r.npc[k],
    a = actor(r, k)
  if (!a) throw Error('Choose a caster.')
  if (
    combat &&
    (['cast', 'prepare', 'release', 'item', 'sustain', 'veil', 'sever', 'forfeit'].includes(
      m.action,
    ) ||
      (m.action === 'trigger' && !s?.anchors[m.index ?? 0]?.permanent))
  )
    requireOpening(f, r)
  if (m.bonus !== undefined && (!s || !['cast', 'prepare'].includes(m.action)))
    throw Error('No unstable control test.')
  if (
    !Number.isInteger(m.index ?? 0) ||
    (m.index ?? 0) < 0 ||
    !Number.isInteger(m.amount ?? 0) ||
    (m.amount ?? 0) < 0 ||
    (m.action !== 'expire' && (m.amount ?? 0) > 4)
  )
    throw Error('Invalid option.')
  if (
    s &&
    ['cast', 'prepare', 'release', 'permanent', 'improve', 'work'].includes(m.action) &&
    (!gifted(s) || s.severed || s.veiled)
  )
    throw Error('Requires an active sorcerer.')
  if (s && m.action === 'cast' && s.guilt)
    throw Error('Resolve the pending guilt test before another casting.')
  if (m.choices.ruling !== undefined && !gm) throw Error('Only the GM can override a roll.')
  let approach: Live['approach']
  const changes: Changes = {},
    lines: string[] = []
  const finish = (outcome: string) => {
    if (combat) resolveFalls(f, r, changes, lines)
    return {
      ...report(
        f,
        r.names[k] + ' · ' + (spells.find((x) => x.id === m.id)?.name || m.action),
        outcome,
        lines,
        settle(r, changes),
      ),
      settled: true,
      approach,
    }
  }
  const update = (p: Patch & Partial<Enemy>) => patch(changes, k, p)
  const action = () => {
    if (combat) {
      spend(f, r, k)
      if (effectsOf(a).some((e) => e.boosted)) update(endBoost(a))
    }
  }
  const i = m.index ?? 0,
    amount = m.amount ?? 0
  const selected = m.target || k
  if (!Object.hasOwn(r.names, selected)) throw Error('Choose a participant.')
  if (['item', 'abjure', 'sever'].includes(m.action) && !onField(field, selected))
    throw Error('Choose a participant outside reserve.')
  const onlyGM = () => {
    if (!gm) throw Error('GM only.')
  }
  const downtime = () => {
    if (combat) throw Error('Requires time outside combat.')
  }
  const test = async (
    who: string,
    skill: 'lore' | 'power' | 'agility' | 'insight' | 'alertness',
    extra = 0,
    cost = '',
  ) => {
    const x = { ...r.pc[who], ...changes[who] }
    const carry = approach ? 0 : (x.approach?.carry ?? 0)
    // Only the initiating soldier's own test gets this choice. Area responses
    // and other owners' rolls are separate, even when the caster is in the area.
    const ownTest = who === k && ['study', 'finding', 'guilt', 'resist', 'abjure'].includes(m.action)
    const adjust = ownTest ? m.choices.adjust : 0
    const plus = x.battleEdge ? ['Company victory'] : []
    const minus = snags(x, skill, combat)
    if (carry) {
      approach = x.approach
      const sources = carry > 0 ? plus : minus
      sources.push('Previous approach')
      if (!adjust)
        lines.push('Previous approach · ' + (carry > 0 ? 'Edge' : 'Snag') + ' · ' + r.names[who])
    }
    if (extra > 0) plus.push('Tutor and grimoire')
    if (extra < 0) minus.push(...Array(-extra).fill(m.action))
    const { net, modifiers } = rollModifiers(plus, minus, adjust)
    if (adjust) lines.push(...modifiers)
    const useEdge =
      net > 0 && net < 3 && !cost && x.stress < 4 && field.responseRisk && who !== k
        ? await field.responseRisk(who, skill)
        : m.risk
    // Ask the roller before any dice. The caster cannot spend someone else's stress.
    const pay = rollOptions(x, net, cost).includes('pay') && (await field.responsePay?.(who, skill))
    const mode: Mode =
      net < 0
        ? pay
          ? 'pay'
          : 'snag'
        : net >= 3
          ? 'free'
          : net > 0 && useEdge && !cost && x.stress < 4
            ? 'edge'
            : 'normal'
    const check = {
      skill,
      id: m.action,
      name: m.action,
      detail: '',
      rating: x.skills[skill].rating,
      ...(cost === 'risk' ? { risk: m.action } : cost ? { take: m.action } : {}),
    }
    if (net < 0)
      lines.push(
        r.names[who] + (pay ? ' · Took 1 stress to cancel the Snag' : ' · Snag · keep worse'),
      )
    const label = m.action + ' · ' + skill + ' ' + check.rating + '% · ' + mode
    let dice = await draw(diceCount(mode), 100, { pc: who, label })
    let first
    if (canRetry(x, check, mode, dice) && (await retry(dice, who, label))) {
      first = dice
      dice = await draw(first.length, 100, { pc: who, label: 'Stubborn · ' + label })
      lines.push(r.names[who] + ' · Stubborn · ' + first.join(' / ') + ' failed · +1 stress')
    }
    const v = resolveTest(x, check, mode, dice, net, first)
    patch(changes, who, v.changes)
    lines.push(
      r.names[who] +
        ' · ' +
        skill +
        ' ' +
        dice.join(' / ') +
        ' vs ' +
        x.skills[skill].rating +
        '% · ' +
        v.outcome,
    )
    return v
  }
  const luck = async (
    id: 'errancy' | 'fire-luck',
    label: string,
    pc: string | undefined,
    risk?: boolean,
  ) => {
    if (!pc) {
      const [die] = await draw(1, 100, { label })
      lines.push(label + ' · ' + die + ' vs 50%')
      return grade(die, 50)
    }
    // Control can spend the Company Edge before errancy. Release can return
    // stress first. Keep eligibility at the start of a simultaneous area hit.
    const soldier = r.pc[pc]
    const roller = {
      ...soldier,
      stress: changes[pc]?.stress ?? soldier.stress,
      battleEdge: changes[pc]?.battleEdge ?? soldier.battleEdge,
    }
    const plan = spellLuckPlan(roller, id)
    const { test, plus, net } = plan
    if (id === 'errancy' && plan.mode === 'edge' && risk === undefined)
      risk = await field.chooseErrancy?.(r.names[pc], plus, pc)
    if (id === 'fire-luck' && plan.mode === 'edge' && field.responseRisk && pc !== k)
      risk = await field.responseRisk(pc, label)
    const mode = plan.mode === 'edge' && risk !== true ? 'normal' : plan.mode
    const dice = await draw(diceCount(mode), 100, { pc, label })
    const result = resolveTest(roller, test, mode, dice, net)
    if (Object.keys(result.changes).length) patch(changes, pc, result.changes)
    const kept = dice[result.kept]
    lines.push(
      label +
        ' · ' +
        r.names[pc] +
        ' · ' +
        dice.join(' / ') +
        (dice.length > 1 ? ' → ' + kept : '') +
        ' vs 50% · ' +
        result.outcome,
    )
    if (plus.length) lines.push('Edge · ' + plus.join(', ') + ' · ' + mode)
    return grade(kept, 50)
  }
  const fireLuck = async (id: string, caster: string, c: Choices) => {
    const { people, pc, enemy, risk } = fireResponse(field, caster, id, c)
    if (pc && !people.includes(pc)) throw Error('Choose the most affected soldier for NPC Luck.')
    const label = r.names[id] + (enemy ? ' · Enemy · reverse Luck' : ' · Ally · Luck')
    const g = await luck('fire-luck', label, pc, risk)
    return enemy ? 3 - g : g
  }
  if (m.action === 'field') {
    onlyGM()
    if (
      !mysticFields.includes(m.value ?? '') ||
      !Number.isInteger(amount) ||
      amount < 0 ||
      amount > 4
    )
      throw Error('Choose field and Magnitude.')
    update({ field: m.value, magnitude: amount })
    if (m.value === 'dead') {
      endFocus(r, k, changes)
      update({ effects: [], ...(s ? { prepared: [] } : {}) })
    }
    return finish('Field · ' + m.value + ' · Magnitude ' + amount)
  }
  if (m.action === 'veil' || m.action === 'sever') {
    if (!s || !gifted(s) || a.severed || !able(s) || heldFast(s))
      throw Error('Requires magical power.')
    action()
    endFocus(r, k, changes)
    if (m.action === 'veil') {
      update({ veiled: !a.veiled })
      return finish(a.veiled ? 'Power restored' : 'Power set aside')
    }
    onlyGM()
    if (
      k === selected ||
      s.veiled ||
      !m.value ||
      s.field === 'dead' ||
      enchant(s, 'affliction') ||
      flawsOf(s).some((x) => x.name === 'Mute')
    )
      throw Error('Confirm speaking another sorcerer’s true name.')
    endFocus(r, selected, changes)
    patch(changes, selected, { severed: true, ...(r.pc[selected] ? { prepared: [] } : {}) })
    return finish(r.names[selected] + ' · Power severed')
  }
  if (m.action === 'stop') {
    if (!focus(a) || (m.id && m.id !== focus(a)))
      throw Error('No spell matching the current focus.')
    endFocus(r, k, changes)
    return finish('Concentration ended')
  }
  if (m.action === 'end' || m.action === 'focus') {
    const e = effectsOf(actor(r, selected))[i]
    const convert = m.action === 'focus'
    if (convert && !canMaintain(a)) throw Error('Unable to concentrate.')
    if (!e || e.id !== m.id || (m.casting && m.casting !== e.casting))
      throw Error(convert ? 'Choose your own fixed spell.' : 'Choose a current effect.')
    const own = e.source === key(r, k)
    if (
      convert &&
      (!s || !own || !e.seconds || s.focus.id || !spellsOf(s).some((sp) => sp.id === e.id))
    )
      throw Error('Choose your own fixed spell and end other focus first.')
    if (!own) onlyGM()
    if (!e.seconds || !own) {
      dropEffect(r, selected, e, changes)
      return finish('Effect ended')
    }
    const matches = fixedCastings(r, k).filter(
      (row) => row.effect.id === e.id && row.effect.casting === e.casting,
    )
    if (!e.casting && matches.length > 1 && (!gm || !m.legacyTargets?.includes(selected)))
      throw Error('Ask the GM to identify the recipients of this older casting.')
    if (convert) update({ focus: { id: e.id, details: e.details } })
    for (const { target, effect } of matches) {
      if (!e.casting && matches.length > 1 && !m.legacyTargets?.includes(target)) continue
      const rows = effectsOf(after(r, changes, target))
      patch(changes, target, {
        effects: convert
          ? rows.map((x) => (x === effect ? { ...x, duration: 'Concentration', seconds: 0 } : x))
          : rows.filter((x) => x !== effect),
      })
      lines.push(r.names[target] + (effect.item ? ' · ' + effect.item : ''))
    }
    return finish(convert ? 'Concentrating' : 'Effect ended')
  }
  if (m.action === 'expire') {
    if (![5, 60, 3600, 86400].includes(amount)) throw Error('Choose elapsed time.')
    if (combat) throw Error('Rounds advance on the board.')
    if (s && s.damage >= 4 && s.anchors.some((x) => !x.permanent)) onlyGM()
    update(tick(a, amount))
    return finish('Time passed · ' + amount + ' seconds')
  }
  const continuing = m.action === 'sustain' && m.id === 'fire-talent' && !!m.choices.note
  if (continuing) {
    if (!canMaintain(a) || focus(a) !== m.id)
      throw Error('Requires active Fire Talent concentration and an available action.')
    if (n) onlyGM()
  }
  if (m.action === 'sustain' && !continuing) {
    if (!canMaintain(a)) throw Error('Unable to spend an action maintaining a spell.')
    const e = enchant(a, m.id)
    if (m.id === 'protection' ? !e : focus(a) !== m.id) throw Error('No active spell.')
    action()
    if (m.id === 'protection') {
      // p. 52. Maintaining this Protection continues its own focus only.
      if (e?.duration !== 'Concentration' || e.source !== key(r, k) || focus(a) !== m.id)
        endFocus(r, k, changes)
      update({ effects: effectsOf(a).map((x) => (x.id === m.id ? { ...x, boosted: true } : x)) })
    } else if (m.id === 'pain')
      for (const id of Object.keys(r.names)) {
        if (combat && enchant(actor(r, id), 'pain')?.source === key(r, k)) skip(f, id)
      }
    return finish('Action spent maintaining ' + m.id)
  }
  if (n && ['slots', 'refill', 'forfeit'].includes(m.action)) {
    onlyGM()
    if (m.action === 'slots') {
      if (
        !m.slots ||
        m.slots.length !== 4 + (n.magnitude ?? 0) ||
        m.slots.some((id) => id && !spells.some((x) => x.id === id))
      )
        throw Error('Choose valid spells.')
      update({ slots: m.slots })
    } else if (m.action === 'refill') {
      downtime()
      update({ usedSlots: [] })
    } else {
      if (!n.slots?.[i] || n.usedSlots?.includes(i)) throw Error('Choose an unused spell.')
      update({ usedSlots: [...(n.usedSlots ?? []), i] })
    }
    return finish(
      m.action === 'refill'
        ? 'New day'
        : m.action === 'slots'
          ? 'Daily list saved'
          : 'Spell forfeited for stress',
    )
  }
  if (m.action === 'study') {
    downtime()
    if (!['Tutor', 'Grimoire', 'Both', 'Experiment'].includes(m.value ?? ''))
      throw Error('Choose a study method.')
    if (m.studyException) onlyGM()
    const d = learning(s, m.id, m.value ?? '', gm && m.studyException === true)
    if (m.studyException) lines.push('GM exception · grimoire study')
    const roll = await test(k, d.skill, Number(d.edge), 'pay')
    if (roll.ok) update({ learned: [...s.learned, m.id] })
    return finish(d.duration + (roll.ok ? ' · learned' : ' · study again'))
  }
  if (m.action === 'guilt') {
    if (!s || ![0, 1, 2, 3].includes(amount)) throw Error('Choose the scope of the act.')
    const v = await test(k, traumas.Misery.skill, -amount)
    update({ guilt: false })
    if (!v.ok) {
      update(failedTrauma(s, 'Misery', changes[k], 2))
      const { resilience, stress } = changes[k]
      if (resilience !== undefined && stress !== undefined)
        lines.push(
          'Resilience · ' + resilience + ' of ' + s.magnitude + ' marked · ' + stresses[stress],
        )
      if (changes[k].stress === 5) {
        lines.push(
          'Lost to Misery · ' +
            traumas.Misery.effect +
            ' for one hour. Resolve the aftermath under Trauma.',
        )
      }
      if (v.critical) {
        const name = flawsOf(s).some((x) => x.name === 'Tainted')
          ? (await field.chooseTaint?.()) ||
            taint[
              (await draw(2, 10, { label: 'Tainted flaw', gm: true })).reduce((a, b) => a + b) - 2
            ]
          : 'Tainted'
        if (!flawsOf(s).some((x) => x.name === name))
          update(addFlaw(s, name, name === 'Phobia' ? 'Choose the source with the GM' : ''))
        lines.push(name + ' · confirm any duplicate or choice with the GM.')
      }
    }
    return finish(v.ok ? 'Guilt resisted' : 'Guilt · 2 stress')
  }
  if (m.action === 'prophecy') {
    onlyGM()
    if (s?.focus.id !== 'necromancy') throw Error('Requires Necromancy.')
    const remaining = remainingQuestions(s)
    const dice = await draw(snags(s, 'power').length ? 2 : 1)
    const g = Math.min(...dice.map((x) => grade(x, s.skills.power.rating)))
    if (remaining === 1) endFocus(r, k, changes)
    else update({ questionsLeft: remaining - 1 })
    // report() writes the outcome to the shared combat tracker. Only the local
    // result can contain the secret roll or the truth of the foretelling.
    const result = finish('Question answered')
    result.lines.push('Secret Power · ' + dice.join(' / ') + ' vs ' + s.skills.power.rating + '%')
    result.outcome = g === 3 ? 'True · reveal costs or dangers' : g === 2 ? 'True' : 'False'
    return result
  }
  if (m.action === 'finding') {
    if (s?.focus.id !== 'finding') throw Error('Requires Finding.')
    const skill =
      m.skill === 'insight' ||
      (m.skill === 'both' && s.skills.insight.rating < s.skills.alertness.rating)
        ? 'insight'
        : 'alertness'
    const v = await test(k, skill, -amount)
    return finish(v.ok ? 'Trace found' : 'Nothing discerned')
  }
  if (m.action === 'spirit') {
    onlyGM()
    if (!s || !['', 'Possession', 'Feeding', 'Attacking'].includes(m.value ?? ''))
      throw Error('Choose a spirit condition.')
    update({ spirit: m.value })
    return finish(m.value || 'Freed')
  }
  if (m.action === 'resist') {
    if (s?.focus.id !== 'psychic-projection') throw Error('Requires Psychic Projection.')
    const v = await test(
      k,
      'power',
      amount > s.magnitude ? -1 : 0,
      amount >= s.magnitude + 2 || !m.risk ? 'pay' : 'risk',
    )
    update({ spirit: v.ok ? '' : 'Attacking' })
    return finish(v.ok ? 'Spirit driven off' : 'Spirit attacks again')
  }
  if (m.action === 'feed' || m.action === 'recover') {
    downtime()
    if (!s || (m.action === 'feed' ? s.spirit !== 'Feeding' : !!s.spirit))
      throw Error('Check the spirit condition.')
    const dice = m.action === 'feed' ? await draw(2, 10) : [-1, -1]
    for (const [j, skill] of (['power', 'strength'] as const).entries()) {
      const stat = skill === 'power' ? 'drainedPower' : 'drainedStrength',
        loss = Math.max(-s[stat], dice[j])
      if (loss < 0 && skill === 'strength' && strengthLocked(s)) {
        lines.push('Weakened prevents recovering drained Strength.')
        continue
      }
      const rating = s.skills[skill].rating - loss
      if (rating <= 0) update({ damage: 5 })
      update({
        [stat]: Math.min(99, s[stat] + loss),
        ['skills.' + skill + '.rating']: Math.max(1, Math.min(99, rating)),
      })
    }
    if (changes[k]?.damage === 5) {
      update(interrupt(s, changes[k]))
      lines.push('Slain · concentration and preparations end. Existing anchors remain.')
    }
    return finish(m.action === 'feed' ? 'One day of feeding' : 'One day of recovery')
  }
  if (m.action === 'abjure') {
    if (s?.focus.id !== 'abjuration' || selected === k)
      throw Error('Choose another host or spirit.')
    if (amount > s.magnitude || m.choices.taglock) return finish('Spirit immune')
    if (m.value === 'spirit') spellWound(f, r, selected, 1, changes, lines, combat)
    if (amount === s.magnitude && !(await test(k, 'power')).ok) {
      if (m.value === 'host') spellWound(f, r, selected, 1, changes, lines, combat)
      const stress = changes[k]?.stress ?? s.stress
      if (m.risk && stress < 2) update({ stress: stress + 1 })
      else spellWound(f, r, k, 1, changes, lines, combat)
      endFocus(r, k, changes)
      return finish('Spirit fought through')
    }
    if (m.value === 'host' && r.pc[selected]) patch(changes, selected, { spirit: '' })
    return finish('Spirit driven away')
  }

  if (m.action === 'clearBlend') {
    if (!s || s.blends[i]?.id !== m.id) throw Error('Choose a pending blend.')
    update({ blends: s.blends.filter((_, j) => j !== i) })
    return finish('Blend closed · casting costs retained')
  }
  const anchor = s?.anchors[i]
  if (
    anchor &&
    !anchor.permanent &&
    !(anchor.days > 0) &&
    ['permanent', 'improve', 'work', 'trigger', 'item'].includes(m.action)
  )
    throw Error('The anchor expired.')
  if (m.action === 'classify') {
    onlyGM()
    if (
      !anchor ||
      anchor.id !== m.id ||
      anchor.activation ||
      (m.value !== 'item' && m.value !== 'condition')
    )
      throw Error('Choose an unclassified anchor.')
    const anchors = structuredClone(s.anchors)
    anchors[i].activation = m.value
    update({ anchors })
    return finish(m.value === 'item' ? 'Item · deliberate use' : 'Conditional trigger')
  }
  if (m.action === 'skipTrigger') {
    onlyGM()
    if (!combat || !anchor || anchor.id !== m.id)
      throw Error('Review the current round and anchor.')
    markAnchor(f, s, k, i, false)
    return finish('Condition not met · round ' + f.round)
  }
  if (m.action === 'permanent' || m.action === 'improve' || m.action === 'work') {
    downtime()
    if (!anchor || anchor.id !== m.id || !able(s) || heldFast(s))
      throw Error('Choose a current anchor and an able maker.')
    if (m.action === 'work') {
      if (!m.work) throw Error('Confirm the completed work.')
      const { patch: progress, extra, status } = recordWork(r, k, i, m.work, gm)
      update(progress)
      lines.push(
        dayLabel(m.work.days) +
          ' · 2 hours per day · ' +
          [k, ...m.work.helpers].map((x) => r.names[x]).join(', '),
      )
      if (extra) lines.push('Maker’s spell clock advanced ' + dayLabel(extra) + '.')
      return finish('Anchor work · ' + status.done + ' / ' + status.required + ' days')
    }
    const anchors = structuredClone(s.anchors)
    if (m.action === 'permanent') {
      onlyGM()
      if (anchor.permanent) throw Error('Already permanent.')
      const ids = [k, ...(m.choices.assistants ?? [])]
      if (ids.length > 3 || new Set(ids).size !== ids.length)
        throw Error('Choose up to two other contributors.')
      const shares =
        m.shares ?? ids.map((_, j) => Math.floor(10 / ids.length) + Number(j < 10 % ids.length))
      if (
        !Array.isArray(shares) ||
        shares.length !== ids.length ||
        shares.some((n) => !Number.isInteger(n) || n <= 0) ||
        shares.reduce((a, b) => a + b, 0) !== 10
      )
        throw Error('Divide exactly 10 Power between the contributors.')
      for (const [j, x] of ids.entries()) {
        const h = r.pc[x],
          cost = shares[j]
        if (!canContribute(h)) throw Error('Choose able sorcerers to contribute Power.')
        if (h.skills.power.rating <= cost) throw Error('Each contributor needs sufficient Power.')
        patch(changes, x, { 'skills.power.rating': h.skills.power.rating - cost })
        lines.push(r.names[x] + ' · −' + cost + ' Power')
      }
      anchors[i].permanent = true
      if (anchors.filter((x) => !x.permanent).length >= 2 * s.magnitude)
        update({ stress: relieveStress({ ...s, anchors }) })
    } else {
      if (!anchorWork(anchor).ready)
        throw Error('Complete the required anchor work before adding an augmentation.')
      const spend = m.choices.spend
      const effect = increases(s, anchor).find((o) => {
        const keys = new Set([...Object.keys(o.spend), ...Object.keys(spend)])
        return [...keys].every((key) => (o.spend[key] ?? 0) === (spend[key] ?? 0))
      })
      if (!effect) throw Error('Add exactly one effect point and retain the anchor duration.')
      anchors[i].choices = { ...anchor.choices, spend: effect.spend }
      anchors[i].power = (anchor.power ?? plan(s, m.id, anchor.choices).used) + 1
      lines.push(effect.label)
      anchors[i].later++
      delete anchors[i].work
    }
    update({ anchors })
    return finish(m.action === 'permanent' ? 'Permanent anchor' : 'Anchor augmented')
  }
  if (!continuing && !['cast', 'prepare', 'release', 'trigger', 'item'].includes(m.action))
    throw Error('Unknown spell action.')
  const triggering = m.action === 'item' || m.action === 'trigger',
    release = m.action === 'release'
  const held = s?.prepared.find((x) => x.id === m.id)
  if (triggering && (!anchor || anchor.id !== m.id)) throw Error('Choose a current anchor.')
  if (triggering && anchor.activation !== (m.action === 'item' ? 'item' : 'condition'))
    throw Error('Check the anchor activation with the GM.')
  if (triggering) onlyGM()
  if (m.action === 'item') {
    const reason = itemBlock(r.pc[selected])
    if (reason) throw Error(reason)
  }
  if (release && !held) throw Error('Spell not prepared.')
  const stored = triggering
    ? anchor.choices
    : release && held?.formula
      ? JSON.parse(held.formula)
      : basic
  const fire = continuing ? sustainedFire(a.fireFocus ?? '') : undefined
  let c: Choices = fire
    ? {
        ...basic,
        spend: fire.focus.spend,
        exemptions: fire.focus.exemptions,
        target: m.choices.target,
        targets: m.choices.targets,
        distance: m.choices.distance,
        note: m.choices.note,
        fireLevel: m.choices.fireLevel,
        fireSource: m.choices.fireSource,
        fireLuck: m.choices.fireLuck,
        sourceArea: m.choices.sourceArea,
        taglock: !!fire.focus.tagRef,
        tag: Object.keys(r.names).find((id) => key(r, id) === fire.focus.tagRef),
      }
    : triggering || release
      ? {
          ...stored,
          target: m.choices.target,
          structure: m.choices.structure,
          targets: m.choices.targets,
          distance: m.choices.distance,
          unseen: m.choices.unseen,
          // A prepared Force can move an object or guide a newly selected shot on release.
          item: release && m.id === 'force' ? m.choices.item : m.choices.item || stored.item,
          masks: m.choices.masks,
          fireLuck: m.choices.fireLuck,
          sourceArea: m.choices.sourceArea,
          // An anchored counter has no live target until activation.
          counterId: m.choices.counterId,
          alteration: m.choices.alteration,
          revisions: m.choices.revisions,
        }
      : assisted(r, k, publicChoices(m.choices))
  if (!triggering && !release) {
    if (
      typeof c.spend !== 'object' ||
      !['auto', 'normal', 'edge', 'free', 'pay', 'snag'].includes(c.mode) ||
      ['ingredient', 'exertion', 'exhaust', 'taglock', 'dark', 'expert'].some(
        (x) => typeof c[x as keyof Choices] !== 'boolean',
      )
    )
      throw Error('Invalid spell choices.')
  }
  let p = fire ?? (s ? plan(s, m.id, c, m.action === 'prepare') : npcPlan(n, i, c))
  const { sp, base } = p
  let { reach, target, details } = p
  let duration = base === 'Healing' ? '1 day' : p.duration
  let v = c.spend
  // A change of field around the maker cannot alter an existing anchor.
  let power = triggering ? (anchor.power ?? p.used) : p.used
  const partner = c.partner || k
  const together = partner !== k
  if (v.blend && !release && !triggering) {
    if (!s || !c.blendWith || !onField(field, partner) || !knowsSpell(r.pc[partner], c.blendWith))
      throw Error('Choose a caster who knows the paired spell.')
    if (together && !c.simultaneous)
      throw Error('Confirm that both sorcerers are casting at the same time.')
  }
  const proxy = m.action === 'item' ? selected : k
  if (combat && ['Charm', 'Compulsion'].includes(base) && (triggering || !v.anchor))
    throw Error('Charm and Compulsion have no effect in combat.')
  if (combat && !release && !triggering && !['1 round', '1 action'].includes(p.casting))
    throw Error('This takes ' + p.casting + '. Prepare before combat.')
  let area = spellArea(field, proxy, reach, target, c, base, m.action === 'trigger')
  if (!release && !triggering && c.assistants?.some((id) => !onField(field, id)))
    throw Error('Choose assistants outside reserve.')
  if (!continuing && !triggering && c.taglock && (!c.tag || !Object.hasOwn(r.names, c.tag)))
    throw Error('Identify the owner of the taglock.')
  const damagingEnergy = base === 'Blast' || (base === 'Fire Talent' && c.note === 'Ignite')
  const areas = damagingEnergy ? spellAreas(r, sp.id) : new Map<string, string>()
  const covered =
    damagingEnergy &&
    m.action !== 'prepare' &&
    (continuing || triggering || !v.anchor) &&
    dampened(areas, c.sourceArea)
  const selectedExemptions = () =>
    exemptions(
      r,
      area.ids,
      target,
      c,
      triggering || release || continuing,
      m.action === 'prepare' || !!v.anchor,
    )
  let exceptions = selectedExemptions()
  let reviewed = ''
  const confirmArea = async () => {
    if (!exceptions.summary && !continuing) return
    const affected = area.ids.filter((id) => !exceptions.skip.has(id)).map((id) => r.names[id])
    if (c.structure && !exceptions.site) affected.unshift(c.structure)
    const source = covered
      ? 'Source inside Dampening · ' + areas.get(c.sourceArea!)
      : areas.size
        ? 'Source outside Dampening'
        : ''
    const review = [
      sp.name,
      continuing ? fireIntent(c) : '',
      source,
      'Centre · ' + (c.structure || r.names[area.center]),
      reach,
      target,
      'Affected · ' + (affected.join(', ') || 'none'),
      exceptions.summary,
    ]
      .filter(Boolean)
      .join(' · ')
    if (review === reviewed) return
    await field.confirmArea?.(review)
    reviewed = review
  }
  await confirmArea()
  if (continuing) lines.push(reviewed)
  else if (exceptions.summary) lines.push(exceptions.summary)
  const counterTarget = (e: Effect) =>
    (e.casting === c.counterId && !!e.casting) || e.id === c.counterId
  if (
    ['Dispel', 'Thaumaturgy'].includes(base) &&
    m.action !== 'prepare' &&
    (triggering || !v.anchor)
  ) {
    const effect = effectsOf(actor(r, area.center)).find(counterTarget)
    if (effectsOf(actor(r, area.center)).filter(counterTarget).length > 1)
      throw Error('Select the individual casting.')
    if (!effect || effect.source === key(r, proxy))
      throw Error('Choose a spell cast by someone else.')
    if (base === 'Thaumaturgy') {
      const members = castingMembers(r, area.center, effect)
      const known = r.pc[proxy]
        ? spellsOf(r.pc[proxy]).some((x) => x.id === effect.id)
        : r.npc[proxy]?.slots?.includes(effect.id)
      if (
        !known ||
        !effect.seconds ||
        (effect.id === 'light-talent' && effect.amount > 0) ||
        members.some((member) => member.id === proxy)
      )
        throw Error('Alter a known fixed spell on someone else.')
      // A rejected change must leave the spell, action and any anchor intact.
      for (const member of members) alterSpell(member.effect, c, 1 + (v.options ?? 0))
    }
  }
  const projectile =
    base === 'Force' && c.item && r.pc[area.center]
      ? carriedAmmo(r.pc[area.center]).find((stack) => stack.id === c.item)
      : undefined
  if (base === 'Force' && c.item && !projectile)
    throw Error('Choose ammunition carried by the target.')
  if (base === 'Keenness' && m.action !== 'prepare' && (triggering || !v.anchor)) {
    const wielder = r.pc[area.center]
    if (!c.item || c.item === 'unarmed') {
      if (area.center !== proxy) throw Error('Choose a weapon or ammunition for another soldier.')
    } else {
      if (wielder && !count(wielder, c.item)) throw Error('Choose a carried weapon or ammunition.')
      if (keenness(actor(r, area.center), c.item))
        throw Error('Keenness already affects this weapon stack. Choose another weapon.')
    }
  }
  if (
    base === 'Scrying' &&
    v.contact &&
    !r.pc[area.center]?.enlistment.spells.some((x) => x.id === 'scrying') &&
    !r.pc[area.center]?.learned.includes('scrying') &&
    !r.npc[area.center]?.slots?.includes('scrying')
  )
    throw Error('Choose another sorcerer who knows Scrying.')
  if (base === 'Scrying' && v.contact && area.center === k)
    throw Error('Choose a different observer.')
  if (base === 'Conjuring' && c.note === 'Observed') throw Error('The object must be unseen.')
  if (fire) {
    action()
  } else if (triggering) {
    if (anchor.permanent && combat && m.action === 'trigger') markAnchor(f, s, k, i, true)
    if (!anchor.permanent) {
      const anchors = s.anchors.filter((_, j) => j !== i)
      update({
        anchors,
        ...(s.anchors.filter((x) => !x.permanent).length > 2 * s.magnitude
          ? { stress: relieveStress({ ...s, anchors }) }
          : {}),
      })
    }
    if (m.action === 'item') {
      const user = r.pc[proxy]
      if (combat) spend(f, r, proxy)
      patch(
        changes,
        proxy,
        interrupt(user, { stress: (changes[proxy]?.stress ?? user.stress) + 1 }),
      )
    }
    lines.push(
      anchor.permanent && combat ? 'Permanent anchor · round ' + f.round : 'Anchor activated',
      details,
    )
    if (duration === 'Concentration')
      patch(changes, proxy, {
        ...beginFocus(m.id, details, v),
        // Activation pays no separate Necromancy focus cost to refund later.
        ...(base === 'Necromancy' ? { resilientFocus: true } : {}),
      })
  } else if (s) {
    action()
    const req: Request = {
      bonus: m.bonus,
      id: m.id,
      choices: c,
      action: release
        ? ('release' as const)
        : m.action === 'prepare'
          ? ('prepare' as const)
          : ('cast' as const),
    }
    const roll = magicTest(s, req)
    if (roll.test) approach = s.approach
    let dice = roll.test ? await draw(['normal', 'pay'].includes(roll.mode) ? 1 : 2) : []
    let first: number[] | undefined
    if (
      roll.test &&
      canRetry(s, roll.test, roll.mode, dice, c.exertion) &&
      (await retry(dice, k, 'control'))
    ) {
      first = dice
      dice = await draw(first.length)
    }
    let magic = resolveMagic(s, req, dice, false, first)
    const saved = magic.offer && (await save())
    if (magic.odd && req.bonus === undefined) {
      if (!allocate) throw Error('Assign the two unstable-field augmentations to this roll.')
      req.bonus = await allocate(s, req, magic.odd)
      if (!req.bonus) throw Error('Choose the two extra augmentations.')
    }
    if (saved || (magic.odd && !magic.augmented)) magic = resolveMagic(s, req, dice, saved, first)
    if (magic.augmented) {
      c = magic.augmented
      p = plan(s, m.id, c, m.action === 'prepare', true)
      ;({ reach, target, details } = p)
      duration = base === 'Healing' ? '1 day' : p.duration
      v = c.spend
      power = p.used
      area = spellArea(field, proxy, reach, target, c, base)
      // An unstable field can expand the area after the control roll.
      exceptions = selectedExemptions()
      await confirmArea()
    }
    update(magic.changes)
    lines.push(...magic.lines)
    const idx =
      dice.length === 2 &&
      (grade(dice[1], s.skills.power.rating) - grade(dice[0], s.skills.power.rating)) *
        (roll.mode === 'snag' ? -1 : 1) >
        0
        ? 1
        : 0
    if (!release) {
      for (const id of c.assistants ?? []) {
        const fail = !!first || dice[idx] > s.skills.power.rating
        lines.push(r.names[id] + (fail ? ' · +1 stress' : ' · assisted'))
        if (fail) patch(changes, id, { stress: r.pc[id].stress + 1 })
      }
      if (c.dark) update({ guilt: true })
    }
    if (magic.awry || (release && c.unseen && !['Self', 'None', 'Touch'].includes(reach))) {
      return finish('Awry · GM decides the effect')
    }
    if (req.action === 'prepare' && magic.changes.prepared) return finish(magic.outcome)
    if (v.anchor) {
      if (s.anchors.filter((x) => !x.permanent).length >= 2 * s.magnitude)
        update({ stress: Math.min(4, (changes[k].stress ?? s.stress) + 1) })
      if (changes[k].focus?.id)
        update({
          focus: { id: '', details: '' },
          resilientFocus: false,
          ...(base === 'Necromancy' ? { questionsLeft: 0 } : {}),
          ...(focusRituals.includes(base)
            ? { stress: Math.max(1, (changes[k].stress ?? s.stress) - 1) }
            : {}),
        })
      update({
        anchors: [
          ...s.anchors,
          {
            id: m.id,
            choices: { ...c, mode: 'auto', ruling: undefined, adjust: undefined },
            condition: c.trigger!,
            activation: c.activation === 'item' ? 'item' : 'condition',
            power,
            days: seconds(p.effects.anchor) / 86400,
            permanent: false,
            later: 0,
          },
        ],
      })
      return finish('Anchored · ' + p.effects.anchor)
    }
    if (v.blend) {
      const other = r.pc[partner]
      const match = other.blends.find(
        (b) =>
          b.id === c.blendWith &&
          b.choices.blendWith === m.id &&
          b.choices.spend.blend === 1 &&
          (b.partner ?? key(r, partner)) === key(r, k) &&
          (!together ||
            (b.choices.simultaneous &&
              b.round === (combat ? f.round : 0) &&
              b.encounter === (field.encounter ?? ''))),
      )
      if (!match) {
        update({
          blends: [
            ...s.blends,
            {
              id: m.id,
              choices: { ...c, mode: 'auto', ruling: undefined, adjust: undefined },
              partner: key(r, partner),
              round: combat ? f.round : 0,
              encounter: field.encounter ?? '',
              condition: '',
              days: 0,
              permanent: false,
              later: 0,
            },
          ],
        })
        if (changes[k].focus?.id)
          update({ focus: { id: '', details: '' }, resilientFocus: false, questionsLeft: 0 })
        lines.push('Partner · ' + r.names[partner])
        return finish('Awaiting ' + c.blendWith + ' · spend 1 point on each spell')
      }
      const partnerSpell = match
      patch(changes, partner, { blends: other.blends.filter((x) => x !== partnerSpell) })
      lines.push(
        r.names[partner] +
          ' · ' +
          partnerSpell.id +
          ' · ' +
          plan(r.pc[partner], partnerSpell.id, partnerSpell.choices).details,
      )
      return finish('Blended · GM resolves combined effect')
    }
  } else {
    onlyGM()
    if (
      m.action !== 'cast' ||
      n.veiled ||
      n.severed ||
      n.field === 'dead' ||
      heldFast(n) ||
      out(n) ||
      n.usedSlots?.includes(i) ||
      sp.id !== m.id ||
      !('points' in p) ||
      p.used !== p.points
    )
      throw Error('Select an unused slot and spend its exact allowance.')
    if (enchant(n, 'affliction') && sp.components.includes('Words') && !v.words)
      throw Error('Affliction prevents speech.')
    action()
    const usedSlots = [...(n.usedSlots ?? []), i]
    if (focusRituals.includes(base)) {
      const j = c.sacrificeSlot ?? -1
      if (!n.slots?.[j] || usedSlots.includes(j))
        throw Error('Forfeit another unused spell to pay stress.')
      usedSlots.push(j)
    }
    update({ usedSlots, magicFocus: duration === 'Concentration' ? sp.id : '' })
    lines.push(p.casting + ' · ' + details)
    if (c.unseen && !['Self', 'None', 'Touch'].includes(reach)) return finish('Awry · GM decides')
  }
  // Recasting a concentration spell at another point ends the previous area.
  if (duration === 'Concentration' && focus(actor(r, proxy)) === sp.id) {
    for (const who of Object.keys(r.names)) {
      const rows = effectsOf(after(r, changes, who))
      const keep = rows.filter(
        (e) => e.duration !== 'Concentration' || e.source !== key(r, proxy) || e.id !== sp.id,
      )
      if (keep.length !== rows.length) patch(changes, who, { effects: keep })
    }
  }
  if (base === 'Blast' && area.d > 100) {
    // A magic item uses its wielder. A surviving anchor can still fire without an able maker.
    const pc = r.pc[proxy] && able(r.pc[proxy]) ? proxy : m.choices.affected
    if (pc && (!r.pc[pc] || !able(r.pc[pc]) || !onField(field, pc)))
      throw Error('Choose the most affected soldier.')
    const g = await luck('errancy', 'Errancy · Luck', pc, m.risk)
    if (g < 2)
      return finish(
        'Miss by ' + (area.d / 10).toFixed(1) + ' yd' + (g === 0 ? ' toward allies' : ''),
      )
  }
  const casting =
    fire?.focus.casting ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  if (base === 'Fire Talent' && duration === 'Concentration' && !fire) {
    patch(changes, proxy, {
      fireFocus: JSON.stringify({
        spend: v,
        exemptions: c.exemptions,
        power,
        casting,
        tagRef: c.taglock && c.tag ? key(r, c.tag) : undefined,
      }),
    })
  }
  if (c.note && !continuing) lines.push(c.note.slice(0, 180))
  if (covered) {
    lines.push('Source inside Dampening · ' + areas.get(c.sourceArea!))
    return finish('Energy dampened · no harm')
  }
  if (areas.size) lines.push('Source outside Dampening · confirm with GM')
  if (base === 'Blast' && c.structure && f.site && !exceptions.site) {
    const site = f.site
    const hit = impact(site.material, site.weak, Math.max(0, (v.damage ?? 0) - 4))
    site.weak = hit.weak
    site.destroyed = hit.destroyed
    lines.push(
      [
        site.name,
        area.d + ' yd',
        impacts[hit.power],
        hit.destroyed ? 'Destroyed' : hit.weak ? 'Weakened' : 'Standing',
      ].join(' · '),
    )
  }
  const targets = [
    'Resistance',
    'Abjuration',
    'Sense',
    'Finding',
    'Scrying',
    'Necromancy',
    'Psychic Projection',
  ].includes(base)
    ? [proxy]
    : area.ids
  for (const id of targets) {
    if (exceptions.skip.has(id)) continue
    const a = after(r, changes, id)
    const label = r.names[id] + ' · '
    if (base === 'Blast') {
      applyBlast(f, r, proxy, id, sp.id, c, power, changes, lines, combat)
      continue
    }
    const counters = ['Dispel', 'Thaumaturgy'].includes(base)
    const reduction = spellReduction(a, power, proxy === id || counters, c.taglock && c.tag === id)
    if (reduction === null) {
      lines.push(label + 'resisted')
      continue
    }
    if (reduction)
      lines.push(
        label + 'Resistance removes ' + reduction + ' points · check secondary effects with GM.',
      )
    const effective = (x: number) => Math.max(0, (x || 0) - reduction)
    if (
      ['Charm', 'Compulsion'].includes(base) &&
      proxy !== id &&
      !c.willing &&
      ((r.pc[id] && gifted(r.pc[id])) || r.npc[id]?.slots?.length) &&
      (!c.skin || (a.magnitude ?? 0) >= (s?.magnitude ?? n?.magnitude ?? 0))
    ) {
      lines.push(label + 'immune')
      continue
    }
    if (
      base === 'Healing' &&
      ('profile' in a ||
        a.damage >= 3 ||
        c.note === 'Magnitude wound' ||
        (a.damage !== 2 && !sick(a)))
    ) {
      lines.push(label + 'ineligible for Healing')
      continue
    }
    if (base === 'Affliction' && c.masks?.includes(id)) {
      lines.push(label + 'masked')
      continue
    }
    if (base === 'Enervation') {
      if ('profile' in a) patch(changes, id, a.exhausted ? { sick: true } : { exhausted: true })
      else patch(changes, id, exposure(a, 'Exhausted', changes[id]))
      lines.push(label + 'exposure')
      continue
    }
    if (base === 'Fire Talent' && c.note === 'Ignite') {
      let hit = 2 + effective(continuing ? (c.fireLevel ?? v.fire) : v.fire)
      // The printed fire severity applies unless a response modifies it.
      // Inability to defend is not a critical failure.
      if (heldFast(a) || ('profile' in a ? out(a) : !able(a))) {
        lines.push(label + 'cannot respond · base fire damage')
      } else if ('profile' in a) {
        hit += 1 - (await fireLuck(id, proxy, c))
      } else {
        const g = await test(id, 'agility')
        hit += g.ok ? (g.critical ? -2 : -1) : Number(g.critical)
      }
      if (hit) spellWound(f, r, id, hit, changes, lines, combat)
    }
    if (base === 'Dispel' || base === 'Thaumaturgy') {
      const e = effectsOf(a).find(counterTarget)
      if (!e) throw Error('Choose an active spell on the target.')
      if (base === 'Dispel') {
        if (e.power > effective(v.counter)) lines.push(label + 'Dispel insufficient')
        else {
          for (const member of castingMembers(r, id, e)) {
            dropEffect(r, member.id, member.effect, changes)
            lines.push(r.names[member.id] + ' · ' + e.name + ' dispelled')
          }
        }
      } else {
        for (const member of castingMembers(r, id, e)) {
          const { effect, summary } = alterSpell(member.effect, c, 1 + effective(v.options))
          const who = member.id
          if (!effect) dropEffect(r, who, member.effect, changes)
          else
            patch(changes, who, {
              effects: effectsOf(after(r, changes, who)).map((x) =>
                x === member.effect ? effect : x,
              ),
            })
          lines.push(r.names[who] + ' · Thaumaturgy · ' + e.name + ' · ' + summary)
        }
      }
      continue
    }
    const flash = base === 'Light Talent' ? effective(v.flash) : 0
    if (flash === 1) {
      if (combat) skip(f, id)
      else if (r.pc[id]) patch(changes, id, { panic: true })
      lines.push(label + 'dazed · lose next action')
      continue
    }
    const blind = Math.max(0, flash - 1)
    if (duration === 'Instant' && !blind) {
      lines.push(label + sp.effects)
      continue
    }
    const amount =
      base === 'Keenness'
        ? 1 + effective(v.keen)
        : base === 'Protection'
          ? 1 + effective(v.protect)
          : base === 'Resistance'
            ? v.counter || 0
            : blind
    const recipientDetails =
      blind && reduction
        ? describeSpell(sp, p.fields, { ...p.effects, flash: p.fields.flash.options[flash].value })
            .details
        : details
    const e: Effect = {
      source: key(r, proxy),
      casting,
      caster: r.names[proxy],
      name: sp.name,
      id: sp.id,
      power: Math.max(0, power - reduction),
      ...(duration !== 'Instant' && duration !== 'Concentration' && !reduction
        ? { spend: { ...v } }
        : {}),
      duration: blind ? blind + (blind === 1 ? ' round' : ' rounds') : duration,
      seconds: blind * 5 || seconds(duration),
      amount,
      item: base === 'Keenness' ? weaponKey(c.item || 'unarmed') : c.item || '',
      ...(projectile ? { rangeYards: distanceYards(reach) } : {}),
      details: projectile ? details + ' · Next shot · ' + projectile.name : recipientDetails,
      note: c.note || '',
      muted: !!v.mute,
      boosted: false,
    }
    patch(changes, id, {
      effects: [
        ...effectsOf(a).filter(
          (x) => x.id !== sp.id || (sp.id === 'keenness' && x.item !== e.item),
        ),
        e,
      ],
    })
    if (e.item) lines.push(label + e.item)
    if (base === 'Pain' && combat) skip(f, id)
    if (['Charm', 'Compulsion'].includes(base)) lines.push('End on any threat of harm or stress.')
    if (base === 'Compulsion' && c.note === 'Sleep' && r.pc[id])
      patch(changes, id, interrupt(r.pc[id], { unconscious: true }, true))
    lines.push(
      label +
        sp.name +
        ' · ' +
        e.duration +
        (projectile ? ' · ' + projectile.name + ' · ' + reach : ''),
    )
  }
  return finish((continuing ? 'Maintain · ' : 'Cast · ') + sp.name)
}
