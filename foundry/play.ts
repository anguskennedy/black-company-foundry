import {
  arcanaDefaults,
  enchant,
  forceRange,
  heldFast,
  keen,
  sick,
  ward,
  type Wizardry,
} from './arcana'
import { serviceDefaults, featsOf, count, type Service } from './service'
import { requiredRisk, trait, traitTests, traitFactors, technique } from './traits'
import { soldierSchema, type Soldier } from '../src/schema'
import { validate } from '../src/validate-soldier'
import { protection, quality, weaponsFor, wornArmour, wornName } from './equipment'
import { cap, skills, type Skill } from '../src/rules/tables'

export const stresses = ['No stress', 'Shaky', 'Distraught', 'Appalled', 'Broken', 'Lost']
export const damage = ['Unhurt', 'Stunned', 'Wounded', 'Maimed', 'Dying', 'Slain']
export const conditions = ['Exhausted', 'Drunk', 'Sick', 'Overencumbered'] as const
export const locations = ['Left leg', 'Right leg', 'Gut', 'Chest', 'Left arm', 'Right arm', 'Head']
export const stressAdvice = [
  'Act normally.',
  'Act normally.',
  'You may risk stress but cannot take it voluntarily.',
  'Snag on Command, Insight and Power. You may still risk stress.',
  'Snag on all skills. No voluntary stress. Only failed trauma can push you further.',
  'Resolve trauma with the GM. On returning to Appalled, erase advancement marks.',
]
export const harmAdvice = [
  'Fit for duty.',
  'Lose your next action, then clear Stunned unless hurt worse.',
  'Lose your next action. Check Infection and treatment.',
  'Lose your next action. Check the hit location and seek treatment.',
  'Incapacitated. Test Luck when called.',
  'The soldier has fallen.',
]

export type HeldSpell = { id: string; details: string; formula?: string; absorbed?: boolean }
export type Live = Service &
  Wizardry & {
    dailyUses: string[]
    spent: string[]
    prepared: (HeldSpell & { focused: boolean })[]
    focus: HeldSpell
    enlistment: Soldier
    skills: Soldier['skills']
    stress: number
    damage: number
    unconscious: boolean
    dyingSuccess: number
    dyingFailure: number
    infection: boolean
    treated: boolean
    worn: boolean
    shield: boolean
    conditions: Record<(typeof conditions)[number], boolean>
    injuries: string[]
    injuryHistory: string[]
    woundCount: number
    actionOwed: boolean
    // Attached only to a roll snapshot, never persisted on the soldier.
    approach?: { carry: number; revision: number }
    notes: string
  }

export function readSoldier(text: string): Soldier {
  if (text.length > 512000) throw Error('This soldier record exceeds the 500 KB limit.')
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw Error('Unreadable soldier record. Reopen enlistment and check your choices.')
  }
  if (data?.format !== 'black-company.soldier' || data.purpose !== 'share')
    throw Error('Enlistment requires a public soldier record.')
  const parsed = soldierSchema.safeParse(data)
  if (!parsed.success)
    throw Error(
      'Invalid soldier at ' +
        (parsed.error.issues[0].path.join('.') || 'record') +
        '. Use schema 1, playtest 3.1 (20261109).',
    )
  return validate(parsed.data)
}

export function newSoldier(enlistment: Soldier): Live {
  return {
    ...serviceDefaults(),
    ...arcanaDefaults(),
    enlistment,
    dailyUses: [],
    spent: enlistment.spells.filter((sp) => sp.outOfIngredients).map((sp) => sp.id),
    prepared: enlistment.spells
      .filter((sp) => sp.prepared)
      .map((sp) => ({ id: sp.id, details: '', focused: sp.duration === 'Concentration' })),
    focus: { id: '', details: '' },
    skills: structuredClone(enlistment.skills),
    stress: 0,
    damage: 0,
    unconscious: false,
    dyingSuccess: 0,
    dyingFailure: 0,
    infection: false,
    treated: false,
    worn: enlistment.armour.equipped,
    shield: enlistment.armour.shield,
    conditions: { Exhausted: false, Drunk: false, Sick: false, Overencumbered: false },
    injuries: [],
    injuryHistory: [],
    woundCount: 0,
    actionOwed: false,
    notes: '',
  }
}

type TestKey = Skill | 'luck'
export type Test = {
  id: string
  name: string
  skill: TestKey
  rating: number
  detail: string
  weapon?: Soldier['weapons'][number]
  ranged?: boolean
  risk?: string
  take?: string
  exposure?: boolean
  extraDamage?: number
  daily?: string
}

export function actions(s: Live) {
  const checks: Test[] = skills.map((skill) => ({
    id: skill,
    name: cap(skill),
    skill,
    rating: s.skills[skill].rating,
    detail: '',
  }))
  checks.push({ id: 'luck', name: 'Luck', skill: 'luck', rating: 50, detail: 'No advancement' })
  const attacks: Test[] = []
  for (const w of weaponsFor(s).reverse()) {
    if (w.id !== 'unarmed' && !count(s, w.id)) continue
    const skill =
      quality(w.id, 'Heavy') && s.skills.strength.rating < s.skills[w.skill].rating
        ? 'strength'
        : w.skill
    const profile = { skill, rating: s.skills[skill].rating }
    attacks.push({
      id: 'weapon-' + w.id,
      name: w.name,
      weapon: w,
      ...profile,
      ranged: w.skill === 'shooting',
      // The original enlistment note describes both grips of the same axe.
      // An attack always uses just one of those grips, including on older sheets.
      detail:
        w.id === 'battleaxe'
          ? 'One hand'
          : [w.range === cap(profile.skill) ? '' : w.range, w.notes].filter(Boolean).join(' · '),
    })
    if (quality(w.id, 'Thrown'))
      attacks.push({
        id: 'throw-' + w.id,
        name: 'Throw ' + w.name.toLowerCase(),
        weapon: w,
        skill: 'agility',
        rating: s.skills.agility.rating,
        detail: '10 yd',
        ranged: true,
      })
  }
  const specials: Test[] = [
    {
      id: 'dodge',
      name: 'Dodge',
      skill: 'agility',
      rating: s.skills.agility.rating,
      detail: 'Against a separate attack only',
    },
  ]
  if (featsOf(s).some((f) => f.id === 'surgeon'))
    specials.push({
      id: 'surgery',
      name: 'Surgery',
      skill: 'lore',
      rating: s.skills.lore.rating,
      detail: 'Surgeon · Treat a dying soldier',
    })
  if (s.damage === 4)
    specials.unshift({
      id: 'dying',
      name: 'Stay alive',
      skill: 'luck',
      rating: 50,
      detail: 'Three successes before three failures',
    })
  if (trait(s, 'Stitches'))
    specials.push({
      id: 'stitches',
      name: 'First aid · Craft',
      skill: 'craft',
      rating: s.skills.craft.rating,
      detail: 'Stitches · Use the encounter to treat a patient.',
    })
  specials.push(...traitTests(s))
  return { checks, attacks, specials }
}

export const blocked = (s: Live) => s.conditions.Exhausted || s.conditions.Drunk || sick(s)

export function snags(s: Live, skill: TestKey, combat = false): string[] {
  if (skill === 'luck') return []
  const out: string[] = conditions.filter(
    (c) =>
      s.conditions[c] &&
      (c !== 'Overencumbered' || ['agility', 'strength', 'stealth'].includes(skill)),
  )
  if (enchant(s, 'affliction') && !s.conditions.Sick) out.push('Affliction')
  if (enchant(s, 'illusion')?.note === 'Overwhelming') out.push('Illusion')
  if (enchant(s, 'light-talent')?.amount) out.push('Blinded')
  if (skill === 'shooting' && trait(s, 'One Eye')) out.push('One Eye')
  if (
    !combat &&
    ['alertness', 'command', 'craft', 'stealth'].includes(skill) &&
    trait(s, 'Incompetent')
  )
    out.push('Incompetent')
  const armour = wornArmour(s)
  if (
    armour &&
    ((skill === 'stealth' && armour.id !== 'light-armour') ||
      (skill === 'agility' && armour.agility))
  )
    out.push(wornName(s))
  if (s.stress === 4 || (s.stress === 3 && ['command', 'power', 'insight'].includes(skill)))
    out.push(stresses[s.stress])
  return out
}

export const modes = {
  normal: 'Normal',
  edge: 'Edge',
  free: '3+ Edges',
  snag: 'Snag',
  pay: 'Take stress',
}
export type Mode = keyof typeof modes
export function canRoll(s: Live, mode: Mode, net = 0) {
  if (mode === 'edge') return s.stress < 4
  if (mode === 'pay') return s.stress < 2 && net > -3
  return true
}
export const diceCount = (mode: Mode) => (mode === 'normal' || mode === 'pay' ? 1 : 2)
export function grade(roll: number, target: number) {
  if (!Number.isInteger(roll) || roll < 1 || roll > 100) throw Error('Invalid d100 result.')
  const critical = roll === 1 || roll === 100 || roll % 11 === 0
  return roll <= target ? (critical ? 3 : 2) : critical ? 0 : 1
}

export const able = (s: Live) => !s.unconscious && s.damage < 4 && s.stress < 5 && !s.recovery
export const dyingComplete = (s: Live) =>
  s.damage === 4 && (s.dyingSuccess >= 3 || s.dyingFailure >= 3)
export const confirmDying = 'Confirm the completed Dying track on Wounds before treatment.'
export const activeInjuries = (s: Live) => (s.damage >= 3 ? s.injuries : [])
export const location = (die: number) => locations[[6, 0, 1, 2, 2, 3, 3, 4, 5, 6][die % 10]]
export type Movement = 'jump' | 'climb' | 'swim' | 'lift' | 'breath' | 'sprint'
export function movementLimit(s: Live, kind: Movement) {
  const injury = activeInjuries(s).find((x) =>
    x.endsWith(' leg')
      ? ['sprint', 'jump', 'climb'].includes(kind)
      : x === 'Gut'
        ? ['sprint', 'jump', 'lift'].includes(kind)
        : x === 'Chest' && ['sprint', 'jump', 'swim', 'breath'].includes(kind),
  )
  if (injury) return injury + ' injury prevents this movement.'
  if (['sprint', 'swim'].includes(kind)) {
    if (s.conditions.Overencumbered) return 'Cannot ' + kind + ' while overencumbered.'
    if (wornArmour(s) && wornArmour(s)?.id !== 'light-armour')
      return 'Stow ' + wornName(s) + ' before ' + (kind === 'swim' ? 'swimming' : 'sprinting') + '.'
  }
  if (heldFast(s)) return 'Magic prevents movement.'
  return ''
}

export const noDodge = (s: Live) =>
  activeInjuries(s).some((i) => ['Gut', 'Chest', 'Right leg', 'Left leg'].includes(i))

export const usableArms = (s: Live) =>
  Math.max(
    0,
    (trait(s, 'One Arm') ? 1 : 2) - activeInjuries(s).filter((i) => i.endsWith(' arm')).length,
  )
export const usesShield = (s: Live) => s.shield && !trait(s, 'One Arm') && usableArms(s) > 0

export function physicalLimits(s: Live, t: Test) {
  const errors: string[] = []
  const injuries = activeInjuries(s)
  // Sheet skill buttons are deliberate actions. Forced tests (trauma, exposure,
  // resistance and Dying) have their own IDs and must still be resolved.
  if (
    heldFast(s) &&
    (t.weapon ||
      (t.id === t.skill && t.skill !== 'luck') ||
      (t.id.startsWith('feat-') && !t.exposure) ||
      ['dodge', 'aid', 'stitches', 'surgery', 'medicine', 'siege', 'study', 'scrounge'].includes(
        t.id,
      ))
  )
    errors.push('Held by magic. Cannot act or defend.')
  if (t.id === 'dodge' && noDodge(s)) errors.push('Injury prevents dodging.')
  if ((t.ranged || t.skill === 'shooting') && injuries.includes('Head'))
    errors.push('Head injury prevents shooting.')
  if (t.weapon && t.weapon.id !== 'unarmed') {
    const hands = usableArms(s) - Number(usesShield(s))
    if (quality(t.weapon.id, 'Two hands')) {
      if (hands < 2) errors.push('This weapon requires both hands.')
    } else if (hands < 1)
      errors.push(
        usesShield(s)
          ? 'Stow the shield in Kit to use your remaining arm for a weapon.'
          : 'No usable arm for a weapon.',
      )
  }
  return errors
}

// Older soldiers can still have locations marked after healing. Retire those
// before another injury, too, so the next Maimed episode starts clean.
export function injuryRecovery(s: Live, next: number): Partial<Live> {
  const served = s.actionOwed && next < s.damage ? { actionOwed: false } : {}
  if (!s.injuries.length || (s.damage >= 3 && next >= 3)) return served
  return { ...served, injuries: [], injuryHistory: [...(s.injuryHistory ?? []), ...s.injuries] }
}

// Mode is a choice within the calculated circumstances, never a way to change them.
export function rollOptions(s: Live, net: number, fixed: boolean | string = false): Mode[] {
  if (net <= -3) return ['snag']
  if (net < 0) return !fixed && canRoll(s, 'pay', net) ? ['snag', 'pay'] : ['snag']
  if (net >= 3) return ['free']
  if (net && (!fixed || fixed === 'Specialist') && canRoll(s, 'edge')) return ['edge', 'normal']
  return ['normal']
}

export function ruledNet(net: number, ruling?: number) {
  if (ruling === undefined) return net
  if (!Number.isInteger(ruling) || Math.abs(ruling) > 3) throw Error('Check the GM ruling.')
  return ruling
}

export function modifier(n: number) {
  if (!n) return 'No Edges or Snags'
  return Math.abs(n) + (n > 0 ? ' Edge' : ' Snag') + (Math.abs(n) === 1 ? '' : 's')
}

// The roller adds circumstances. Only a GM ruling can replace the total.
// Rebuild the same breakdown from the request for preview, chat and review.
export function rollModifiers(
  plus: string[],
  minus: string[],
  adjust = 0,
  ruling?: number,
  canny = false,
) {
  if (!Number.isInteger(adjust) || Math.abs(adjust) > 3)
    throw Error('Check the extra Edges or Snags.')
  const modifiers: string[] = []
  if (plus.length) modifiers.push('Edge · ' + plus.join(', '))
  if (minus.length) modifiers.push('Snag · ' + minus.join(', '))
  const cancelled = canny && (plus.length > 0 || adjust > 0)
  if (cancelled) modifiers.push('Canny cancels one Edge.')
  const total = plus.length - minus.length + adjust - Number(cancelled)
  if (adjust) {
    const combined = modifiers.length && ruling === undefined
    const summary = total ? 'Total ' + modifier(total) : 'Even'
    modifiers.push('Added ' + modifier(adjust) + (combined ? ' · ' + summary : ''))
  }
  if (ruling !== undefined) modifiers.push('GM ruling · net ' + ruling)
  return { net: ruledNet(total, ruling), modifiers }
}

export function testBlock(s: Live, t: Test, mode: Mode, net?: number) {
  if (t.weapon?.ammunition && !count(s, t.weapon.ammunition.id)) return 'Out of ammunition.'
  // A downed soldier still rolls personal Luck for capture, independently of Dying saves.
  if (t.id === 'capture' && t.skill === 'luck' && s.damage < 5)
    return canRoll(s, mode, net) ? undefined : 'Cannot risk stress for capture.'
  if (s.stress === 5 && s.recovery === 'hour' && t.id !== 'dying')
    return 'Lost · wait one hour, then resolve recovery.'
  if (s.recovery && t.id !== 'follow' && t.id !== 'dying')
    return 'Finish the aftermath under Trauma.'
  if (s.damage === 5) return 'Slain. No tests are available.'
  if (s.unconscious && t.skill !== 'luck') return 'Unconscious. Only Luck tests are available.'
  if (s.damage === 4 && t.id !== 'dying') return 'Dying. Choose Stay alive.'
  if (t.id === 'dying') {
    if (s.damage !== 4 || dyingComplete(s)) return 'Resolve the completed dying track first.'
  } else if (s.stress === 5 && t.id !== 'power') return 'Lost. Test Power for trauma.'
  if (t.daily && s.dailyUses?.includes(t.daily)) return 'Already used today.'
  if (t.take && s.stress >= 2) return 'Cannot take voluntary stress.'
  if (t.risk && s.stress >= 4) return 'Cannot risk stress while Broken.'
  if (
    (t.risk || t.take || requiredRisk(s, t)) &&
    (mode === 'pay' || (mode === 'edge' && t.risk !== 'Specialist'))
  )
    return 'Choose only one stress cost per test.'
  if (!canRoll(s, mode, net ?? -snags(s, t.skill).length)) return 'Check the roll and stress cost.'
  const limit = physicalLimits(s, t)[0]
  if (limit) return limit
  if (
    net !== undefined &&
    !rollOptions(s, net, t.risk || t.take || requiredRisk(s, t)).includes(mode)
  )
    return 'Choose a legal roll mode for the current Edges and Snags.'
}

export type TestOptions = {
  adjust?: number
  context?: string[]
  feat?: string
  combat?: boolean
  forceInRange?: boolean
  ruling?: number
}
export function sheetPlan(s: Live, base: Test, opts: TestOptions = {}) {
  const test = technique(s, base, opts.feat)
  const { plus, minus } = traitFactors(s, test, opts.context)
  minus.push(...snags(s, test.skill, opts.combat))
  if (s.battleEdge) plus.push('Company victory')
  if (s.approach && test.skill !== 'luck')
    (s.approach.carry > 0 ? plus : minus).push('Previous approach')
  if (test.id === 'dying' && enchant(s, 'vitality')) plus.push('Vitality')
  if (opts.forceInRange && forceRange(s, test.weapon?.ammunition?.id)) plus.push('Force')
  if (test.weapon && trait(s, 'Green')) minus.push('Green')
  if (
    usesShield(s) &&
    s.damage !== 1 &&
    !heldFast(s) &&
    (test.id === 'dodge' || (test.weapon && !test.ranged && !physicalLimits(s, test).length))
  )
    plus.push('Shield')
  const { net, modifiers } = rollModifiers(plus, minus, opts.adjust, opts.ruling)
  const fixed = test.risk || test.take || requiredRisk(s, test)
  const mode = rollOptions(s, net, fixed)[0]
  return { test, plus, minus, net, fixed, mode, modifiers }
}
export function canRetry(s: Live, t: Test, mode: Mode, dice: number[], extraRisk = false) {
  if (t.skill === 'luck' || !trait(s, 'Stubborn') || dice.length !== diceCount(mode)) return false
  const cost = Number(
    !!(extraRisk || t.take || t.risk || requiredRisk(s, t) || mode === 'edge' || mode === 'pay'),
  )
  const hits = dice.map((n) => grade(n, t.rating) >= 2)
  return s.stress + cost < 2 && !(mode === 'snag' ? hits.every(Boolean) : hits.some(Boolean))
}
// Preview exactly the severity the sheet will post to chat before target armour.
export function sheetDamage(s: Live, t: Test, critical = false) {
  const w = t.weapon
  if (!w) return
  const base = damage.indexOf(critical ? w.critical : w.damage)
  return damage[Math.min(5, base + keen(s, w.ammunition?.id ?? w.id) + (t.extraDamage ?? 0))]
}
export function resolveTest(
  s: Live,
  t: Test,
  mode: Mode,
  dice: number[],
  net?: number,
  first?: number[],
) {
  const reason = testBlock(s, t, mode, net)
  if (reason) throw Error(reason)
  if (dice.length !== diceCount(mode)) throw Error('Check the roll and stress cost.')
  if (first && !canRetry(s, t, mode, first))
    throw Error('Stubborn requires an eligible failed skill test.')
  const grades = dice.map((n) => grade(n, t.rating))
  // Compare outcomes, not raw numbers. A successful double beats an ordinary success.
  const kept =
    dice.length === 2 && (mode === 'snag' ? grades[1] < grades[0] : grades[1] > grades[0]) ? 1 : 0
  const g = grades[kept],
    ok = g >= 2,
    critical = g === 0 || g === 3
  const outcome = ['Critical failure', 'Failure', 'Success', 'Critical success'][g]
  const hints: string[] = []
  const changes: Record<string, number | boolean | string[]> = {}
  if (s.battleEdge) changes.battleEdge = false
  if (first) hints.push('Stubborn · retried ' + first.join(', ') + ' for 1 stress.')
  if (t.daily) {
    changes.dailyUses = [...(s.dailyUses ?? []), t.daily]
    if (ok) hints.push('Each eligible participant may relieve 1 stress unless Sick or Lost.')
  }
  if (requiredRisk(s, t) || t.risk || t.take)
    hints.push(
      (requiredRisk(s, t) || t.risk || t.take) +
        (t.take ? ' · take 1 stress.' : ' · risk 1 stress.'),
    )

  if (t.weapon) {
    if (ok)
      hints.push(
        sheetDamage(s, t, critical) +
          ' before armour. Gain Momentum. The target loses its unused action.',
      )
    else if (t.ranged)
      hints.push(
        'The target may spend its remaining action.' +
          (critical ? ' Weapon ruined for this fight.' : ''),
      )
    else
      hints.push(
        'If the target has an action left it hits back automatically. No dodge.' +
          (critical ? ' Add two damage steps.' : ''),
      )
  } else if (t.id === 'dodge') {
    hints.push(
      ok
        ? 'Avoid the hit and gain Momentum.' +
            (critical ? ' Take an extra action immediately.' : '')
        : 'Take the hit.' + (critical ? ' Add two damage steps.' : ''),
    )
  } else if (t.id === 'dying') {
    const key = ok ? 'dyingSuccess' : 'dyingFailure'
    changes[key] = Math.min(3, s[key] + (critical ? 2 : 1))
    hints.push(
      changes[key] === 3
        ? ok
          ? 'Return to Maimed and agree a lasting flaw.'
          : 'The soldier is Slain.'
        : (ok ? 'Dying successes' : 'Dying failures') + ' · ' + changes[key] + ' of 3.',
    )
  } else if (t.id === 'surgery') {
    hints.push(
      ok
        ? 'Return the patient to Maimed and remove the resulting flaw.' +
            (critical ? ' Relieve 1 stress.' : '')
        : critical
          ? 'The patient becomes Sick.'
          : 'No improvement.',
    )
  }
  if (t.id !== 'surgery' && critical)
    hints.push(ok ? 'Relieve 1 stress if danger fell.' : 'Gain 1 stress if danger increased.')
  if ((!ok || first) && t.skill !== 'luck' && !blocked(s) && !s.skills[t.skill].advancement)
    changes['skills.' + t.skill + '.advancement'] = true
  const cost =
    Number(!!first) +
    Number(
      !!(
        t.take ||
        mode === 'pay' ||
        ((t.risk || requiredRisk(s, t) || mode === 'edge') && (!ok || first))
      ),
    )
  if (cost && s.stress < 4) changes.stress = Math.min(4, s.stress + cost)
  return { dice, kept, ok, critical, outcome, hints, changes }
}

// A fully stopped blow never worsens a wound. Only the incoming hit is reduced.
export function incoming(s: Live, hit: number, piercing: boolean, die?: number, bypass = false) {
  if (!Number.isInteger(hit) || hit < 0 || hit > 5) throw Error('Unknown hit severity.')
  const after = Math.max(0, hit - (bypass ? 0 : protection(s, piercing, die)) - ward(s))
  const tough = after === 1 && featsOf(s).some((f) => f.id === 'toughened')
  const next =
    after === 0 || s.damage === 5 ? s.damage : Math.max(after, s.damage + (tough ? 0 : 1))
  const changes: Partial<Live> = {}
  if (after && ward(s))
    changes.effects = s.effects
      .map((e) => (e.id === 'protection' ? { ...e, amount: e.amount - 1 } : e))
      .filter((e) => e.id !== 'protection' || e.amount > 0)
  if (after && s.restReady) changes.restReady = false
  if (after && s.treated && s.damage < 5) changes.treated = false
  // Toughened caps the state. The hit still costs one action (pp. 9, 11, 24).
  if (tough && (s.damage === 2 || s.damage === 3)) changes.actionOwed = true
  if (next !== s.damage) {
    Object.assign(changes, injuryRecovery(s, next))
    changes.damage = next
    if (next === 2 || next === 3) {
      changes.woundCount = (s.woundCount ?? 0) + 1
      changes.actionOwed = true
    } else if (s.actionOwed) changes.actionOwed = false
    if (next >= 2 && next <= 4) {
      if (s.late && !s.infection) changes.late = false
      changes.infection = true
      changes.treated = false
    }
    if ((next === 3 || next === 4) && s.stress < 4) changes.stress = s.stress + 1
    if (next === 4) {
      changes.dyingSuccess = 0
      changes.dyingFailure = 0
    }
  }
  return { after, next, changes }
}
