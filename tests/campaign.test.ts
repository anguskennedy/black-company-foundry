import { expect, test } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { example } from './fixtures'
import { shared } from '../src/files'
import { skills } from '../src/rules/tables'
import { newSoldier, actions, incoming, snags, type Live } from '../foundry/play'
import {
  initialField,
  fieldPlan,
  fieldResult,
  marked,
  advancement,
  accept,
  nextDay,
  scar,
  consequence,
  exposure,
  recoverLost,
  type Party,
  type Field,
} from '../foundry/campaign'
import {
  CarePanel,
  Session,
  FieldPanel,
  Supplies,
  TraumaPanel,
  type PanelProps,
} from '../foundry/campaign-sheet'
import {
  addFlaw,
  cash,
  funds,
  count,
  loot,
  quantity,
  weight,
  flawsOf,
  spellsOf,
  relieveStress,
  milestone,
} from '../foundry/service'
import { trait } from '../foundry/traits'
import { start, move, options, resolve, unit, remaining } from '../foundry/skirmish'
import { plan } from '../foundry/sorcery'
function setup() {
  const a = newSoldier(shared(example())),
    b = newSoldier(shared(example(true)))
  const party: Party = {
    a: { s: a, name: 'Stitch', combat: false, owned: true },
    b: { s: b, name: 'Flint', combat: false, owned: true },
  }
  const roll = (kind: Field['kind'], dice: number[], more: Partial<Field> = {}) =>
    fieldResult(party, 'a', { ...initialField, kind, target: 'b', ...more }, dice).changes
  return { a, b, party, roll }
}
function apply(s: Live, patch: Record<string, unknown>) {
  for (const [key, v] of Object.entries(patch)) {
    const bits = key.split('.')
    let node: any = s
    for (const part of bits.slice(0, -1)) node = node[part]
    node[bits.at(-1)!] = v
  }
}
const group: Field = { ...initialField, participants: ['a', 'b'], skill: 'lore' }
test('a group Command roll can use an extra Edge but a substitute already risks stress', () => {
  const { party, a, b } = setup()
  a.skills.command.rating = 40
  b.skills.command.rating = 60
  const order = { ...group, skill: 'command' as const, adjust: 1 }
  expect(fieldPlan(party, 'a', order).mode).toBe('edge')
  expect(fieldResult(party, 'a', order, [70, 81]).changes.a.stress).toBe(1)
  expect(fieldPlan(party, 'b', order)).toMatchObject({ mode: 'normal', fixed: 'Substitute roller' })
  const snag = { ...order, adjust: -1, pay: true }
  expect(fieldPlan(party, 'a', snag).mode).toBe('pay')
  expect(fieldPlan(party, 'b', snag).mode).toBe('snag')
  expect(fieldPlan(party, 'a', { ...snag, adjust: -3 }).mode).toBe('snag')
})
test('group minimum, GM ties, voluntary substitution and one risk limit', () => {
  const { a, b, party, roll } = setup()
  expect(fieldPlan(party, 'a', group).fixed).toBe('')
  expect(fieldPlan(party, 'b', { ...group, adjust: 1 })).toMatchObject({
    mode: 'normal',
    fixed: 'Substitute roller',
  })
  expect(fieldResult(party, 'b', group, [89]).changes).toEqual({
    b: { stress: 1, 'skills.lore.advancement': true },
  })
  expect(fieldResult(party, 'b', group, [14]).changes).toEqual({})
  expect(() => fieldPlan(party, 'b', { ...group, second: 'guile', higher: true })).toThrow(
    'substitute',
  )
  b.skills.lore.rating = a.skills.lore.rating
  expect(fieldPlan(party, 'b', group).notes.join()).toContain('Stitch, Flint')
  expect(fieldPlan(party, 'b', group).fixed).toBe('')
  expect(roll('group', [98], { ...group, second: 'melee', higher: true })).toMatchObject({
    a: { stress: 1, 'skills.melee.advancement': true },
  })
  expect(() => fieldPlan(party, 'a', { ...group, second: 'lore' })).toThrow('distinct')
  a.stress = 4
  expect(() => fieldPlan(party, 'a', { ...group, second: 'melee', higher: true })).toThrow('Broken')
  b.unconscious = true
  expect(() => fieldPlan(party, 'a', group)).toThrow('participating')
})
test('trauma types, extreme terror, one hour, marks and a permanent floor', () => {
  const { a, roll } = setup()
  for (const [type, k] of [
    ['Misery', 'power'],
    ['Outrage', 'insight'],
    ['Terror', 'command'],
  ] as const) {
    expect(roll('trauma', [98], { trauma: type }).a).toEqual({
      stress: 1,
      ['skills.' + k + '.advancement']: true,
    })
  }
  a.stress = 4
  a.skills.craft.advancement = true
  apply(a, roll('trauma', [20, 99]).a)
  expect(a).toMatchObject({ stress: 5, recovery: 'hour', trauma: 'Terror', panic: true })
  expect(() => roll('follow', [23])).toThrow()
  apply(a, recoverLost(a, 'Terror'))
  expect(a.stress).toBe(3)
  expect(skills.every((k) => !a.skills[k].advancement)).toBe(true)
  apply(a, roll('follow', [28, 95]).a)
  expect(a.recovery).toBe('choice')
  expect(() => consequence(a, 'Hateful')).toThrow()
  apply(a, consequence(a, 'Stress'))
  expect(a.stressFloor).toBe(1)
  expect(relieveStress(a, 1)).toBe(1)
  expect(() => consequence(a, 'Stress')).toThrow()
})
test('terror costs the next action once, including across rounds', () => {
  const { a, roll } = setup()
  apply(a, roll('trauma', [99]).a)
  const r = { names: { a: 'A' }, pc: { a }, npc: {} }
  const f = start(r)
  f.objective = { name: 'Hold', rule: 'manual', result: '', detail: '' }
  expect(options(f, r, 'a', 'a').map((o) => o.key)).toEqual(['panic'])
  const result = resolve(f, r, { ...move, pc: 'a', foe: 'a', action: 'panic' })
  expect(result.changes.a.panic).toBe(false)
  expect(unit(result.fight, 'a').spent).toBe(true)
})
test('lasting trauma can add a functioning flaw without changing the import', () => {
  const { a, roll } = setup()
  Object.assign(a, { trauma: 'Terror', recovery: 'choice' })
  apply(a, consequence(a, 'Nervous'))
  expect(roll('group', [92], { ...group, skill: 'alertness', participants: ['a'] }).a.stress).toBe(
    1,
  )
  expect(a.enlistment.flaws).toHaveLength(1)
})
test('prompt first aid prevents infection, late aid cannot and the next day causes sickness', () => {
  const { b, roll } = setup()
  Object.assign(b, { damage: 4, infection: true, stress: 1, unconscious: true })
  expect(roll('aid', [13]).b).toMatchObject({
    infection: false,
    damage: 3,
    scarPending: true,
    stress: 0,
  })
  b.late = true
  apply(b, roll('aid', [13]).b)
  expect(b.infection && b.unconscious && b.treated).toBe(true)
  expect(() => roll('aid', [10])).toThrow('untreated')
  apply(b, nextDay(b))
  expect(b.infection).toBe(false)
  expect(b.conditions.Sick).toBe(true)
  expect(relieveStress(b, 2)).toBe(2)
  expect(roll('surgery', [11]).b).toMatchObject({ stress: 0, scarPending: false })
})
test('surviving a head wound gives a real flaw and surgery removes only the injury', () => {
  const { a, b, roll } = setup()
  Object.assign(b, { damage: 3, scarPending: true, stress: 2 })
  apply(b, scar(b, 'Head', 'Mute'))
  expect(b.unconscious).toBe(true)
  expect(trait(b, 'Mute')).toBeTruthy()
  expect(plan({ ...b, unconscious: false, injuries: [] }, 'blast-fire').errors.join()).toMatch(
    /Mute/,
  )
  expect(flawsOf(b)).toHaveLength(3)
  apply(b, roll('surgery', [11]).b)
  expect(b.unconscious).toBe(true)
  expect(b.stress).toBe(1)
  expect(flawsOf(b)).toEqual(b.enlistment.flaws)
  a.enlistment.feats = []
  expect(() => roll('surgery', [23])).toThrow('Surgeon')
})
test('duplicate injury penalties use the right skill and stop at 1%', () => {
  const { b } = setup()
  Object.assign(b, { scarPending: true, damage: 3 })
  apply(b, scar(b, 'Left arm', ''))
  expect(trait(b, 'One Arm')).toBeTruthy()
  b.scarPending = true
  b.skills.strength.rating = 5
  apply(b, scar(b, 'Right arm', ''))
  expect(b.skills.strength.rating).toBe(1)
  expect(flawsOf(b).filter((f) => f.name === 'One Arm')).toHaveLength(1)
})
test('three days of rest buy one recovery roll, critical relief and temporary injury retirement', () => {
  const { a, b, roll } = setup()
  a.damage = 3
  a.injuries = ['Gut']
  b.stress = 2
  a.conditions.Exhausted = true
  expect(() => roll('rest', [11])).toThrow('three days')
  apply(a, nextDay(a, 3))
  expect(a.conditions.Exhausted).toBe(false)
  const { a: change, b: relief } = roll('rest', [11])
  expect(relief.stress).toBe(1)
  apply(a, change)
  expect(a).toMatchObject({
    damage: 2,
    injuries: [],
    injuryHistory: ['Gut'],
    restReady: false,
    days: 3,
  })
  expect(() => roll('rest', [11])).toThrow()
})
test('second exposure, sickness failure and medicines use the patient and correct damage', () => {
  const { a, b, roll } = setup()
  apply(a, exposure(a, 'Drunk'))
  apply(a, exposure(a, 'Exhausted'))
  expect(a.conditions.Sick).toBe(true)
  apply(a, nextDay(a, 3))
  expect(roll('recover', [21, 88]).a).toMatchObject({ damage: 1, restReady: false })
  expect(roll('recover', [12, 13]).a['conditions.Sick']).toBe(false)
  a.conditions.Sick = false
  b.conditions.Sick = true
  apply(b, nextDay(b, 3))
  expect(roll('medicine', [99]).b).toMatchObject({ damage: 2, infection: true, restReady: false })
  expect(roll('medicine', [21]).b['conditions.Sick']).toBe(false)
  expect(incoming(b, 2, true).changes.restReady).toBe(false)
})
test('session awards are unique, improvements use 0/1/2 dice, gained marks survive review', () => {
  const { a } = setup()
  a.skills.melee.advancement = true
  a.sessionAwards = [true, false, true]
  expect(marked(a, ['lore', '', 'craft'])).toEqual(['melee', 'lore', 'craft'])
  expect(() => marked(a, ['lore', 'lore', ''])).toThrow()
  expect(() => marked(a, ['melee', '', ''])).toThrow()
  a.conditions.Sick = true
  expect(() => marked(a, ['craft', '', ''])).toThrow()
  a.conditions.Sick = false
  expect(advancement(a, 'lore', 30, []).gain).toBe(0)
  expect(advancement(a, 'lore', 32, [4]).gain).toBe(4)
  expect(() => advancement(a, 'melee', 99, [3])).toThrow()
  a.skills.melee.rating = 97
  a.review = [advancement(a, 'melee', 100, [4, 4])]
  a.skills.alertness.advancement = true
  expect(() => marked(a, ['', '', ''])).toThrow()
  apply(a, accept(a))
  expect(a.sessions).toBe(1)
  expect(a.skills.melee).toMatchObject({ rating: 99, advancement: false })
  expect(a.skills.alertness.advancement).toBe(true)
  expect(a.enlistment.skills.melee.rating).toBe(70)
  expect(() => accept(a)).toThrow()
})
test('milestones respect skill and feat limits, active abilities, known magic and prerequisites', () => {
  const { a, b } = setup(),
    base = { detail: '', replace: -1 }
  const req = { ...base, kind: 'Skill' as const, value: 'melee' }
  apply(a, milestone(a, req))
  expect(a.skills.melee.rating).toBe(80)
  expect(() => milestone(a, req)).toThrow()
  apply(a, milestone(a, { ...base, kind: 'Feat', value: 'Stitches' }))
  expect(actions(a).specials.some((t) => t.id === 'stitches')).toBe(true)
  apply(a, milestone(a, { ...base, kind: 'Feat', value: 'Lucky' }))
  expect(() => milestone(a, { ...base, kind: 'Feat', value: 'Cook' })).toThrow()
  apply(a, milestone(a, { ...base, kind: 'Remove flaw', value: 'Curious' }))
  expect(trait(a, 'Curious')).toBeFalsy()
  apply(b, milestone(b, { ...base, kind: 'Spell', value: 'Blast (Cold)' }))
  expect(spellsOf(b)).toHaveLength(11)
  expect(plan(b, 'blast-cold').errors).toEqual([])
  expect(b.enlistment.spells).toHaveLength(10)
})
test('supplies carry between fights, enforce zero, resupply, coin and loot totals', () => {
  const { b } = setup()
  const r = {
    names: { b: 'Flint', x: 'Guard' },
    pc: { b },
    npc: { x: { profile: 'regular' as const, damage: 0, retreated: false, notes: '' } },
  }
  const shot = { ...move, pc: 'b', foe: 'x', action: 'weapon-crossbow', distance: 10 }
  const hit = resolve(start(r), r, shot, [12, 16])
  apply(b, hit.changes.b)
  const next = start(r)
  expect(remaining(b, 'bolts', unit(next, 'b'))).toBe(19)
  expect(b.enlistment.weapons.find((w) => w.id === 'crossbow')?.ammunition?.quantity).toBe(20)
  apply(b, quantity(b, 'bolts', 0))
  expect(options(next, r, 'b', 'x').some((o) => o.key === shot.action)).toBe(false)
  apply(b, quantity(b, 'bolts', 1))
  expect(options(next, r, 'b', 'x').some((o) => o.key === shot.action)).toBe(true)
  apply(b, quantity(b, 'crossbow', 0))
  expect(actions(b).attacks.some((t) => t.weapon?.id === 'crossbow')).toBe(false)
  expect(() => quantity(b, 'bolts', -1)).toThrow()
  const before = weight(b)
  apply(b, loot(b, 'Salt', 2, 3))
  apply(b, cash(b, 16, 0))
  expect(funds(b)[0]).toBe(58)
  expect(count(b, 'loot-' + b.enlistment.items.length)).toBe(2)
  expect(weight(b)).toBeCloseTo(before + 7)
  expect(() => cash(b, -59, 0)).toThrow()
  expect(snags(b, 'stealth')).toEqual([])
})
test('coin previews leave the wallet alone and count the weight of each coin', () => {
  const { a } = setup()
  const original = weight(a)
  const silver = cash(a, 16, 1)
  expect(funds(a)).toEqual([42, 0, 0])
  expect(silver.wallet).toEqual([42, 16, 0])
  apply(a, silver)
  expect(weight(a)).toBeCloseTo(original + 1)
  expect(() => cash(a, -17, 1)).toThrow()
  expect(() => cash(a, -1, 2)).toThrow()
  expect(() => cash(a, 0.5, 0)).toThrow()
  expect(() => cash(a, 9999999, 0)).toThrow()
  expect(funds(a)).toEqual([42, 16, 0])
  apply(a, cash(a, -16, 1))
  expect(funds(a)).toEqual([42, 0, 0])
  expect(weight(a)).toBe(original)
})
test('all campaign controls render for 0.4.0 actors and do not expose private data', () => {
  const { a, party } = setup()
  const p: PanelProps = {
    s: a,
    party,
    self: 'a',
    gm: true,
    disabled: false,
    run: async () => {},
    save: () => {},
    error: () => {},
  }
  const html =
    [CarePanel, Session, Supplies, TraumaPanel]
      .map((C) => renderToStaticMarkup(createElement(C, p)))
      .join('') + renderToStaticMarkup(createElement(FieldPanel, { p, kind: 'group' }))
  for (const label of [
    'Medicines',
    'First aid',
    'Terror',
    'Misery',
    'Outrage',
    'Milestones',
    'Session 1',
    'Stealth',
    'Carried supplies',
    'Add equipment',
  ])
    expect(html).toContain(label)
  expect(html).not.toMatch(/Kenna|Private-only|NaN/)
  const kit = renderToStaticMarkup(createElement(Supplies, p))
  expect(kit).not.toMatch(/Club|Weapons and armour|Choose equipment|<dialog/)
  expect(kit).not.toMatch(/Other gear and loot|Item name|Add item/)
  expect(kit).toContain('Pay and expenses')
  expect(kit).toContain('42 cp · 0 sp · 0 gp')
  expect(kit).toContain('Receive or spend')
  expect(kit).not.toMatch(/Coin amount|Currency|100 cp = 1 sp|>Spend<|>Receive</)
  const readOnly = renderToStaticMarkup(createElement(Supplies, { ...p, disabled: true }))
  expect(readOnly.match(/<button[^>]+aria-haspopup="dialog"[^>]*disabled/g)).toHaveLength(2)
})

test('A1 · closing either Dying track locks aid and surgery until confirmation', () => {
  const { a, b, roll } = setup()
  b.damage = 4
  b.dyingFailure = 2
  const r = {
    pc: { a, b },
    npc: { x: { profile: 'watch' as const, damage: 0, retreated: false, notes: '' } },
    names: { a: 'Surgeon', b: 'Patient', x: 'Watch' },
  }
  const aid = { ...move, pc: 'a', foe: 'x', action: 'aid', patient: 'b' }
  expect(roll('aid', [20]).b.damage).toBe(3)
  expect(resolve(start(r), r, aid, [20]).changes.b.damage).toBe(3)
  for (const dyingFailure of [0, 3]) {
    Object.assign(b, { dyingFailure, dyingSuccess: 3 - dyingFailure })
    expect(() => roll('aid', [20])).toThrow('Dying track')
    expect(() => roll('surgery', [20])).toThrow('Dying track')
    expect(() => resolve(start(r), r, aid, [20])).toThrow('Dying track')
  }
})

test('A11 · Weakened counts only elapsed days with the flaw and blocks both ways of advancing', () => {
  const { a } = setup()
  a.days = 27
  a.skills.strength.rating = 32
  apply(a, addFlaw(a, 'Weakened'))
  for (let i = 0; i < 9; i++) apply(a, nextDay(a, 3))
  apply(a, nextDay(a))
  expect(a.skills.strength.rating).toBe(32)
  apply(a, nextDay(a, 3))
  expect(a.weakenedDays).toBe(1)
  expect(a.skills.strength.rating).toBe(31)
  a.skills.strength.advancement = true
  a.review = [advancement(a, 'strength', 95, [3])]
  expect(a.review[0].gain).toBe(0)
  apply(a, accept(a))
  expect(a.skills.strength).toMatchObject({ rating: 31, advancement: false })
  const award = { kind: 'Skill', value: 'strength', replace: -1, detail: '' } as const
  expect(() => milestone(a, award)).toThrow('Weakened')
  a.skills.strength.advancement = true
  a.review = [advancement(a, 'strength', 95, [4])]
  for (let i = 0; i < 60; i++) apply(a, nextDay(a))
  apply(a, accept(a))
  expect(a.skills.strength.rating).toBe(30)
  a.skills.strength.rating = 25
  for (let i = 0; i < 10; i++) apply(a, nextDay(a, 3))
  expect(a.skills.strength.rating).toBe(25)
  apply(a, milestone(a, { ...award, kind: 'Remove flaw', value: 'Weakened' }))
  expect(advancement(a, 'strength', 95, [3]).gain).toBe(3)
  expect(milestone(a, award)['skills.strength.rating']).toBe(35)
  apply(a, addFlaw(a, 'Weakened'))
  expect(a.weakenedDays).toBe(0)
})

test.each([
  [0, 1, 2],
  [1, 2, 2],
  [2, 3, 3],
  [3, 4, 4],
])('T1 · Lore replaces recovery once at starting damage %i', (damage, ordinary, critical) => {
  const { a, b, roll, party } = setup()
  a.skills.lore.rating = 60
  b.conditions.Sick = true
  b.damage = damage
  b.restReady = true
  for (const [n, expected] of [
    [83, ordinary],
    [99, critical],
  ]) {
    const result = roll('medicine', [n])
    expect(result.b).toMatchObject({ damage: expected, restReady: false })
    expect(result.b['conditions.Sick']).toBeUndefined()
    expect(result.a['skills.lore.advancement']).toBe(true)
    expect(result.b.stress ?? 0).toBe(expected >= 3 ? 1 : 0)
    // Critical failure stress for the healer remains a GM call about increased danger.
    if (n === 99)
      expect(
        fieldResult(party, 'a', { ...initialField, kind: 'medicine', target: 'b' }, [
          n,
        ]).notes.join(),
      ).toContain('danger increased')
    if (expected === 2 || expected === 3)
      expect(result.b).toMatchObject({ infection: true, actionOwed: true })
  }
  for (const n of [31, 11])
    expect(roll('medicine', [n]).b).toMatchObject({ 'conditions.Sick': false, restReady: false })
})
