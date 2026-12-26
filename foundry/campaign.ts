import { skills, type Skill } from '../src/rules/tables'
import {
  able,
  activeInjuries,
  blocked,
  confirmDying,
  dyingComplete,
  grade,
  incoming,
  injuryRecovery,
  locations,
  snags,
  testBlock,
  resolveTest,
  type Mode,
  type Test,
  type Live,
} from './play'
import { trait, requiredRisk, traitFactors } from './traits'
import { absorb, tick, enchant, ageAnchors, sick, heldFast } from './arcana'
import { strengthLocked, addFlaw, featsOf, flawsOf, relieveStress, type Advance } from './service'
import { interrupt, type Patch } from './sorcery'

export const traumas = {
  Terror: {
    skill: 'command',
    effect: 'Panic',
    flaws: ['Drunk', 'Fearful', 'Miserable', 'Nervous', 'Phobia'],
  },
  Misery: {
    skill: 'power',
    effect: 'Paralysis',
    flaws: ['Bloodless', 'Deathwish', 'Drunk', 'Miserable', 'Obsessive'],
  },
  Outrage: {
    skill: 'insight',
    effect: 'Murderous brutality',
    flaws: ['Blind Rage', 'Cavalier', 'Drunk', 'Hateful', 'Unhinged'],
  },
} as const
export type Trauma = keyof typeof traumas
export const care = {
  aid: 'First aid',
  stitches: 'First aid · Stitches',
  surgery: 'Surgery',
  rest: 'Heal wounds',
  recover: 'Recover from sickness',
  medicine: 'Medicines',
}
export type Field = {
  kind: keyof typeof care | 'group' | 'trauma' | 'follow'
  trauma: Trauma
  skill: Skill
  second: Skill | ''
  higher: boolean
  participants: string[]
  target: string
  adjust: number
  edge: boolean
  pay: boolean
  context: string[]
}
export const initialField: Field = {
  kind: 'group',
  trauma: 'Terror',
  skill: 'stealth',
  second: '',
  higher: false,
  participants: [],
  target: '',
  adjust: 0,
  edge: true,
  pay: false,
  context: [],
}
export type Party = Record<string, { name: string; s: Live; combat: boolean; owned: boolean }>
export function minimum(s: Live, a: Skill, b: Skill | '') {
  if (!skills.includes(a) || (b && (!skills.includes(b) || a === b)))
    throw Error('Select distinct skills.')
  const low = b && s.skills[b].rating < s.skills[a].rating ? b : a
  const high = b && low === a ? b : a
  return { low, high, rating: s.skills[low].rating }
}

export function fieldPlan(
  party: Party,
  id: string,
  m: Field,
  situation?: { plus: string[]; minus: string[]; passive?: boolean; hazard?: boolean },
) {
  const { s, combat } = party[id]
  let name = '',
    risk = '',
    skill: Skill = 'lore'
  const notes: string[] = []
  const others = m.participants
  const patient = party[m.target]
  let target = id
  let extra = 0
  if (!Number.isInteger(m.adjust) || Math.abs(m.adjust) > 3) throw Error('Check the situation.')
  if (m.kind === 'group') {
    if (
      !others.includes(id) ||
      new Set(others).size !== others.length ||
      others.some((k) => !party[k] || !able(party[k].s))
    )
      throw Error('Choose participating soldiers who can act, including the roller.')
    // Both skills and every participant are required, even if a substitute rolls.
    for (const k of others) {
      const participant = party[k].s
      if (!situation?.passive && heldFast(participant))
        throw Error('Held by magic. ' + party[k].name + ' cannot participate.')
      if (activeInjuries(participant).includes('Head')) {
        if ([m.skill, m.second].includes('shooting'))
          throw Error('Head injury prevents ' + party[k].name + ' from shooting.')
        if ([m.skill, m.second].some((skill) => skill === 'lore' || skill === 'alertness'))
          notes.push(party[k].name + ' · Head injury prevents reading and standing watch.')
      }
    }
    const minima = others.map((k) => minimum(party[k].s, m.skill, m.second))
    const lowest = Math.min(...minima.map((x) => x.rating))
    const own = minimum(s, m.skill, m.second)
    const substitute = own.rating > lowest
    const higher = !!(m.higher && m.second && s.skills[own.high].rating > own.rating)
    if (substitute && higher)
      throw Error('A substitute cannot also risk stress to use the higher skill.')
    skill = higher ? own.high : own.low
    risk = substitute ? 'Substitute roller' : higher ? 'Higher skill' : ''
    name = others.length > 1 ? 'Group test' : 'Skill test'
    notes.push(
      'Participants · ' + others.map((k) => party[k].name).join(', '),
      'Lowest · ' +
        lowest +
        '% · ' +
        others
          .filter((_, i) => minima[i].rating === lowest)
          .map((k) => party[k].name)
          .join(', '),
    )
  } else if (m.kind === 'trauma') {
    if (!Object.hasOwn(traumas, m.trauma) || s.recovery || s.stress === 5)
      throw Error('Resolve the current trauma first.')
    name = m.trauma
    skill = traumas[m.trauma].skill
    if (name === 'Terror' && trait(s, 'Fearful')) extra--
  } else if (m.kind === 'follow') {
    if (s.recovery !== 'power' || !s.trauma) throw Error('Recover from Lost first.')
    skill = 'power'
    name = 'Aftermath · ' + s.trauma
  } else {
    if (!Object.hasOwn(care, m.kind)) throw Error('Choose a treatment.')
    name = care[m.kind]
    if (m.kind === 'rest' || m.kind === 'recover') {
      if (combat) throw Error('Rest requires three days outside combat.')
      if (m.kind === 'rest' && (sick(s) || ![2, 3].includes(s.damage)))
        throw Error('Heal Wounded or Maimed after curing sickness.')
      if (m.kind === 'recover' && !s.conditions.Sick)
        throw Error(
          sick(s)
            ? 'Affliction ends with the spell. Rest treats separate illness.'
            : 'This soldier is not Sick.',
        )
      if (!s.restReady) throw Error('Record three days of rest before rolling recovery.')
      skill = 'strength'
      if (trait(s, 'Survivor')) notes.push('Survivor · confirm Strength with the GM.')
      if (m.kind === 'rest' && patient && m.target !== id) target = m.target
    } else {
      if (heldFast(s)) throw Error('Held by magic. The medic cannot act.')
      if (!patient || patient.s.damage === 5) throw Error('Choose a living patient.')
      const x = patient.s
      if (dyingComplete(x)) throw Error(confirmDying)
      target = m.target
      if (combat || patient.combat)
        throw Error('Use the encounter for first aid. Other treatment requires downtime.')
      if (m.kind === 'surgery') {
        if (!trait(s, 'Surgeon') || id === target)
          throw Error('A Surgeon must operate on another soldier.')
        if (x.damage !== 4 && !x.scarPending && !flawsOf(x).some((t) => t.injury))
          throw Error('Surgery requires a Dying patient or a resulting flaw.')
      } else if (m.kind === 'medicine') {
        if (!x.restReady)
          throw Error('Record three days of rest on the patient before using medicines.')
        if (!x.conditions.Sick && sick(x))
          throw Error('Affliction ends with the spell. Medicines treat separate illness.')
        if (!x.conditions.Sick || x.damage >= 4) throw Error('Choose a Sick patient who is stable.')
      } else {
        if (x.treated || x.damage < 2)
          throw Error('Choose an untreated Wounded, Maimed or Dying patient.')
        if (m.kind === 'stitches') {
          if (!trait(s, 'Stitches')) throw Error('Requires Stitches.')
          skill = 'craft'
        }
        if (x.infection && x.late) notes.push('One hour has passed. Infection will remain.')
      }
    }
    notes.push((m.kind === 'rest' ? 'Critical relief · ' : 'Patient · ') + party[target].name)
  }
  const test: Test = {
    id: situation?.hazard ? 'hazard' : m.kind,
    name,
    skill,
    rating: s.skills[skill].rating,
    detail: '',
    risk: risk || undefined,
  }
  const mandatory = requiredRisk(s, test)
  if (mandatory && risk) throw Error('The required risk already uses the single stress choice.')
  const factors = traitFactors(s, test, m.context)
  const plus = factors.plus,
    minus = [...snags(s, skill, combat), ...factors.minus]
  if (s.battleEdge) plus.push('Company victory')
  if (s.approach) (s.approach.carry > 0 ? plus : minus).push('Previous approach')
  if (m.kind === 'rest' && enchant(s, 'vitality')) plus.push('Vitality')
  if (m.kind === 'rest' && s.magnitude) plus.push('Magnitude')
  if (extra < 0) minus.push('Fearful')
  if (situation) {
    plus.push(...situation.plus)
    minus.push(...situation.minus)
  }
  const net = plus.length - minus.length + m.adjust
  const fixed = risk || mandatory
  const mode: Mode =
    net < 0
      ? m.pay && !fixed && net > -3 && s.stress < 2
        ? 'pay'
        : 'snag'
      : net >= 3
        ? 'free'
        : net > 0 && m.edge && !fixed && s.stress < 4
          ? 'edge'
          : 'normal'
  const reason = testBlock(s, test, mode, net)
  if (reason) throw Error(reason)
  if (m.adjust)
    notes.push(
      'GM · ' +
        Math.abs(m.adjust) +
        (m.adjust > 0 ? ' Edge' : ' Snag') +
        (Math.abs(m.adjust) > 1 ? 's' : ''),
    )
  if (fixed) notes.push(fixed + ' · risk 1 stress')
  if (plus.length) notes.push('Edge · ' + plus.join(', '))
  if (minus.length) notes.push('Snag · ' + minus.join(', '))
  return { test, mode, net, fixed, notes, target }
}

// pp. 7, 58–59. Resolve the entire gain (including test costs) before the
// ordinary ceiling. Only a soldier already Broken can become Lost.
export function failedTrauma(s: Live, trauma: Trauma, changes: Patch, gain = 1): Patch {
  const result = { ...changes, stress: (changes.stress ?? s.stress) + gain }
  absorb(s, result, 'trauma')
  if (s.stress === 4 && result.stress > 4)
    return interrupt(s, { ...result, stress: 5, trauma, recovery: 'hour' })
  return { ...result, stress: Math.min(4, result.stress) }
}
type Outcome = { ok: boolean; critical: boolean }
export function firstAid(s: Live, roll: Outcome): Patch {
  if (dyingComplete(s)) throw Error(confirmDying)
  if (s.treated || s.damage < 2 || s.damage > 4) throw Error('First aid is unavailable.')
  const patch: Patch = { treated: true }
  if (!roll.ok) {
    if (roll.critical) patch['conditions.Sick'] = true
    return patch
  }
  if (!s.late) patch.infection = false
  if (s.damage === 4) {
    Object.assign(patch, { damage: 3, dyingSuccess: 0, dyingFailure: 0, scarPending: true })
    if (!sick(s) && s.stress < 5) patch.stress = relieveStress(s)
  }
  if (roll.critical && s.damage === 2 && !sick(s))
    Object.assign(patch, injuryRecovery(s, 0), { damage: 0 })
  return patch
}
function sicknessDamage(s: Live, medicine: boolean) {
  // A failed sickness check increases the state even through armour and Toughened.
  const hit = incoming(s, medicine ? 2 : s.damage + 1, true, undefined, true)
  return interrupt(s, hit.changes)
}

export function fieldResult(party: Party, id: string, m: Field, dice: number[], first?: number[]) {
  const { test, net, mode, notes, target } = fieldPlan(party, id, m)
  const s = party[id].s
  const roll = resolveTest(s, test, mode, dice, net, first)
  const patch: Patch = { ...roll.changes }
  const changes: Record<string, Patch> = { [id]: patch }
  const patient = party[target].s
  const p = target === id ? patch : (changes[target] = {} as Patch)
  const current = () => ({ ...patient, ...p })
  const { ok, critical } = roll
  if (m.kind === 'trauma' && !ok) {
    Object.assign(patch, failedTrauma(s, m.trauma, patch))
    if (critical && m.trauma === 'Terror') {
      patch.panic = true
      notes.push('Extreme terror · lose the next action.')
    }
    if (patch.stress === 5) {
      notes.push('Lost · ' + traumas[m.trauma].effect + ' for one hour.')
    }
  }
  if (m.kind === 'follow') {
    patch.recovery = ok ? '' : 'choice'
    if (ok) patch.trauma = ''
    else notes.push('Choose permanent stress or a lasting flaw.')
  }
  if (m.kind === 'aid' || m.kind === 'stitches') Object.assign(p, firstAid(patient, roll))
  if (m.kind === 'surgery') {
    if (ok) {
      if (patient.damage === 4) Object.assign(p, { damage: 3, dyingSuccess: 0, dyingFailure: 0 })
      if (!patient.scarPending && patient.damage !== 4) {
        const i = flawsOf(patient).findLastIndex((t) => t.injury)
        Object.assign(p, {
          seasoned: true,
          serviceFeats: featsOf(patient),
          serviceFlaws: flawsOf(patient).filter((_, j) => j !== i),
        })
      }
      p.scarPending = false
      if (critical) p.stress = relieveStress(patient)
    } else if (critical) p['conditions.Sick'] = true
  }
  if (m.kind === 'rest') {
    patch.restReady = false
    if (ok) {
      patch.damage = s.damage === 3 ? 2 : 0
      Object.assign(patch, injuryRecovery(s, patch.damage))
      if (critical && patient.damage < 5) p.stress = relieveStress(current())
    } else if (critical) patch['conditions.Sick'] = true
  }
  if (m.kind === 'recover' || m.kind === 'medicine') {
    p.restReady = false
    if (ok) p['conditions.Sick'] = false
    else Object.assign(p, sicknessDamage(current(), m.kind === 'medicine' && critical))
  }
  for (const k of Object.keys(changes)) {
    absorb(party[k].s, changes[k])
    if (!Object.keys(changes[k]).length) delete changes[k]
  }
  return { roll, changes, notes: [...notes, ...roll.hints], test, mode }
}
export function recoverLost(s: Live, type: Trauma): Patch {
  if (s.stress !== 5 || !Object.hasOwn(traumas, type) || (s.trauma && s.trauma !== type))
    throw Error('Choose the trauma that caused Lost.')
  const p: Patch = {
    stress: Math.max(3, s.stressFloor),
    trauma: type,
    recovery: 'power',
    review: [],
  }
  for (const k of skills) p['skills.' + k + '.advancement'] = false
  return p
}
export function consequence(s: Live, name: string, detail = ''): Patch {
  if (s.recovery !== 'choice' || !Object.hasOwn(traumas, s.trauma))
    throw Error('Resolve the aftermath first.')
  const p: Patch = { trauma: '', recovery: '' }
  if (name === 'Stress') {
    if (s.stressFloor >= 4) throw Error('Choose a flaw.')
    p.stressFloor = s.stressFloor + 1
    p.stress = Math.min(4, s.stress + 1)
  } else {
    if (!traumas[s.trauma as Trauma].flaws.some((x) => x === name))
      throw Error('Choose a matching flaw.')
    Object.assign(p, addFlaw(s, name, detail))
  }
  return p
}
export const headFlaws = ['Bad Sight', 'Deaf', 'Hideous', 'Mute', 'One Eye']
export function scar(s: Live, where: string, head: string): Patch {
  if (!s.scarPending || !locations.includes(where))
    throw Error('Choose the location of the wound survived.')
  const leg = where.endsWith('leg'),
    arm = where.endsWith('arm')
  const name = leg ? 'Hobbled' : arm ? 'One Arm' : where === 'Head' ? head : 'Ailing'
  if (where === 'Head' && !headFlaws.includes(name)) throw Error('Choose a head injury.')
  const key = leg ? 'agility' : where === 'Head' ? 'alertness' : 'strength'
  const patch: Patch = { scarPending: false }
  if (s.damage === 3 && !s.injuries.includes(where)) {
    patch.injuries = [...s.injuries, where]
    if (where === 'Head') Object.assign(patch, interrupt(s, { unconscious: true }, true))
  }
  if (flawsOf(s).some((t) => t.name === name))
    patch['skills.' + key + '.rating'] = Math.max(1, s.skills[key].rating - 10)
  else Object.assign(patch, addFlaw(s, name, '', true))
  return patch
}
export function nextDay(s: Live, n = 1): Patch {
  if (![1, 3].includes(n)) throw Error('Choose one or three days.')
  if (s.damage >= 4) {
    if (s.anchors.length) return { anchors: s.anchors, ...ageAnchors(s, 86400 * n) }
    throw Error('Stabilise the soldier first.')
  }
  const p: Patch = { days: s.days + n, dailyUses: [] }
  const healing = !!enchant(s, 'healing') && s.damage < 3 && (s.damage === 2 || sick(s))
  Object.assign(p, tick(s, 86400 * n))
  if (s.anchors.length && !p.anchors) p.anchors = s.anchors
  if (strengthLocked(s)) {
    const elapsed = (s.weakenedDays ?? 0) + n
    p.weakenedDays = elapsed % 30
    if (elapsed >= 30 && s.skills.strength.rating > 30)
      p['skills.strength.rating'] = s.skills.strength.rating - 1
  }
  if (s.resilience) p.resilience = Math.max(0, s.resilience - Math.floor(((s.days % 3) + n) / 3))
  if (n === 3 || healing)
    Object.assign(p, interrupt({ ...s, ...p }, {}, true), {
      restReady: s.conditions.Sick || s.infection || s.damage >= 2,
      'conditions.Exhausted': false,
      'conditions.Drunk': false,
    })
  if (s.infection) Object.assign(p, { 'conditions.Sick': true, infection: false, late: false })
  return p
}
export { exposure } from './arcana'

export const questions = [
  'Cunning · Did scouting, stealth, deception or teamwork achieve a useful goal?',
  'Intelligence · Was valuable information gained or used?',
  'Camaraderie · Did the soldiers bond or come into conflict?',
]
export function marked(s: Live, bonus: string[]) {
  if (s.damage === 5 || s.stress === 5 || s.review.length)
    throw Error('Resolve outstanding recovery or advancement first.')
  const marks = skills.filter((k) => s.skills[k].advancement)
  if (bonus.length !== 3) throw Error('Review all three questions.')
  for (const [i, key] of bonus.entries()) {
    if (!key) continue
    if (s.squadSession || !s.sessionAwards[i])
      throw Error('Only unanimous squad awards can add marks.')
    const k = skills.find((x) => x === key)
    if (!k || marks.includes(k) || blocked(s))
      throw Error(
        'Choose a different unchecked skill for each award. Conditions may prevent new marks.',
      )
    marks.push(k)
  }
  return marks
}
export function advancement(s: Live, k: Skill, roll: number, dice: number[]): Advance {
  const rating = s.skills[k].rating
  const g = grade(roll, rating)
  if (
    dice.length !== (g === 0 ? 2 : g === 1 ? 1 : 0) ||
    dice.some((n) => !Number.isInteger(n) || n < 1 || n > 4)
  )
    throw Error('Check improvement dice.')
  return {
    skill: k,
    rating,
    roll,
    dice,
    gain:
      k === 'strength' && strengthLocked(s)
        ? 0
        : Math.min(
            99 - rating,
            dice.reduce((a, b) => a + b, 0) + (k === 'power' ? s.magnitude : 0),
          ),
  }
}
export function accept(s: Live): Patch {
  if (!s.review.length || s.damage === 5 || s.stress === 5) throw Error('No session to resolve.')
  const p: Patch = { review: [], sessions: s.sessions + 1, sessionAwards: [], squadSession: 0 }
  for (const entry of s.review) {
    const { skill, rating, roll, dice } = entry
    // A month can pass between review and acceptance. Never restore a lost point.
    if (skill === 'strength' && strengthLocked(s) && s.skills.strength.advancement) {
      p['skills.strength.advancement'] = false
      continue
    }
    if (
      !skills.includes(skill) ||
      rating !== s.skills[skill].rating ||
      !s.skills[skill].advancement
    )
      throw Error('The reviewed marks or ratings changed. Restore them before applying.')
    p['skills.' + skill + '.rating'] = rating + advancement(s, skill, roll, dice).gain
    p['skills.' + skill + '.advancement'] = false
  }
  return p
}
