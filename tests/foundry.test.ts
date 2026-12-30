import { test, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { example, fixture } from './fixtures'
import { shared, backup } from '../src/files'
import {
  actions,
  canRoll,
  grade,
  incoming,
  newSoldier,
  readSoldier,
  resolveTest,
  snags,
  sheetPlan,
  sheetDamage,
} from '../foundry/play'
import { CompanySheet } from '../foundry/sheet'
import { RollDialog, weaponGroups } from '../foundry/roll-dialog'

const soldier = shared(example())
const getStitch = () => newSoldier(readSoldier(JSON.stringify(soldier)))

test('extra circumstances stack with automatic sources for one roll and a GM can override the total', () => {
  const s = getStitch()
  const test = actions(s).checks.find((t) => t.skill === 'command')!
  s.approach = { carry: -1, revision: 2 }
  const even = sheetPlan(s, test, { adjust: 1 })
  expect(even).toMatchObject({ mode: 'normal', net: 0 })
  expect(even.modifiers).toEqual(['Snag · Previous approach', 'Added 1 Edge · Even'])
  expect(sheetPlan(s, test)).toMatchObject({ mode: 'snag', net: -1 })
  expect(sheetPlan(s, test, { adjust: 3 })).toMatchObject({ mode: 'edge', net: 2 })
  expect(sheetPlan(s, test, { adjust: 1, ruling: -3 })).toMatchObject({ mode: 'snag', net: -3 })
  expect(() => resolveTest(s, test, 'pay', [20], -3)).toThrow()
  for (const adjust of [-4, 4, 1.5, NaN, Infinity, '1' as unknown as number])
    expect(() => sheetPlan(s, test, { adjust })).toThrow(/Edges/)
})

test('create a live soldier without sharing references with the initial ratings', () => {
  const s = getStitch()
  const { checks, attacks, specials } = actions(s)
  expect(Object.fromEntries(checks.map((t) => [t.skill, t.rating]))).toEqual({
    ...fixture,
    luck: 50,
  })
  expect(attacks.map((t) => [t.id, t.rating])).toEqual([
    ['weapon-sword', 70],
    ['weapon-dagger', 70],
    ['throw-dagger', 60],
    ['weapon-unarmed', 50],
  ])
  expect(specials.map((t) => [t.id, t.rating])).toEqual([
    ['dodge', 60],
    ['surgery', 30],
  ])
  expect(attacks[0].detail).toBe('One hand')
  s.skills.melee.rating = 74
  expect(actions(s).attacks[0].rating).toBe(74)
  expect(s.enlistment.skills.melee.rating).toBe(70)
  expect(JSON.stringify(s)).not.toMatch(/Kenna|Private-only reminder|privateIdentity|privateNotes/)
})
test('reject private files, corrupt files, extra fields, unsupported versions and illegal records', () => {
  for (const bad of [
    backup(example()),
    { ...soldier, schemaVersion: 2 },
    { ...soldier, rulesVersion: '3.2' },
    { ...soldier, privateNotes: 'secret' },
    { ...soldier, weapons: [] },
    { ...soldier, items: [] },
    { ...soldier, state: { ...soldier.state, stress: 'Broken' } },
    { ...soldier, skills: { ...soldier.skills, melee: { rating: 92, advancement: false } } },
  ])
    expect(() => readSoldier(JSON.stringify(bad))).toThrow()
  expect(() => readSoldier('{')).toThrow('Unreadable')
  expect(() => readSoldier('x'.repeat(512001))).toThrow('500 KB')
  expect(readSoldier(JSON.stringify(shared(example(true)))).spells).toHaveLength(10)
})
test('all one hundred results against every rating, including 01, doubles and 00', () => {
  for (let target = 1; target <= 99; target++) {
    const outcomes = Array.from({ length: 100 }, (_, i) => grade(i + 1, target))
    expect(outcomes.filter((g) => g >= 2)).toHaveLength(target)
    expect(outcomes.flatMap((g, i) => (g === 0 || g === 3 ? [i + 1] : []))).toEqual([
      1, 11, 22, 33, 44, 55, 66, 77, 88, 99, 100,
    ])
    expect(outcomes[0]).toBe(3)
    expect(outcomes[99]).toBe(0)
  }
  for (const i of [0, 1.5, 101, NaN]) expect(() => grade(i, 70)).toThrow()
})
test('Edge and Snag respect outcome quality and the listed weapon critical', () => {
  const s = getStitch(),
    sword = actions(s).attacks[0]
  const rehearsal = resolveTest(s, sword, 'edge', [71, 61])
  expect(rehearsal).toMatchObject({ outcome: 'Success', kept: 1, changes: {} })
  expect(rehearsal.hints[0]).toContain('Maimed')
  const crit = resolveTest(s, sword, 'edge', [2, 66])
  expect(crit).toMatchObject({ outcome: 'Critical success', kept: 1, changes: {} })
  expect(crit.hints[0]).toContain('Slain')
  expect(resolveTest(s, sword, 'snag', [98, 77])).toMatchObject({
    outcome: 'Critical failure',
    kept: 1,
  })
  expect(resolveTest(s, sword, 'edge', [77, 98])).toMatchObject({
    outcome: 'Failure',
    kept: 1,
    changes: { stress: 1, 'skills.melee.advancement': true },
  })
  expect(resolveTest(s, sword, 'free', [77, 98]).changes).not.toHaveProperty('stress')
  expect(resolveTest(s, sword, 'pay', [20]).changes).toEqual({ stress: 1 })
  expect(() => resolveTest(s, sword, 'edge', [20])).toThrow()
})
test('stress restrictions, armour and blocked advancement affect the right skills', () => {
  const s = getStitch()
  const { checks, attacks } = actions(s)
  expect(snags(s, 'stealth')).toEqual(['Chainmail'])
  s.stress = 2
  expect(canRoll(s, 'pay')).toBe(false)
  expect(canRoll(s, 'edge')).toBe(true)
  s.stress = 3
  expect(snags(s, 'power')).toEqual(['Appalled'])
  expect(snags(s, 'agility')).toEqual([])
  s.stress = 4
  expect(canRoll(s, 'edge')).toBe(false)
  expect(canRoll(s, 'free')).toBe(true)
  expect(snags(s, 'luck')).toEqual([])
  expect(resolveTest(s, checks[12], 'normal', [100]).changes).toEqual({})
  s.stress = 0
  s.conditions.Drunk = s.conditions.Exhausted = true
  expect(snags(s, 'stealth')).toHaveLength(3)
  expect(() => resolveTest(s, checks[8], 'pay', [14])).toThrow()
  expect(resolveTest(s, attacks[0], 'normal', [90]).changes).toEqual({})
})
test('counterattacks, separate defence rolls, throws, Heavy weapons and surgery', () => {
  const s = getStitch()
  const { attacks, specials } = actions(s)
  expect(resolveTest(s, attacks[0], 'normal', [90]).hints[0]).toContain('automatically')
  expect(resolveTest(s, specials[0], 'normal', [11]).hints[0]).toContain('extra action')
  expect(resolveTest(s, specials[1], 'normal', [11]).hints[0]).toContain('Maimed')
  const miss = resolveTest(s, attacks[2], 'normal', [88])
  expect(miss.hints[0]).toContain('ruined')
  expect(miss.changes).toEqual({ 'skills.agility.advancement': true })
  const heavy = newSoldier(shared(example(false, { special: 'Heavy bow' })))
  expect(actions(heavy).attacks[0]).toMatchObject({
    name: 'Heavy bow',
    skill: 'strength',
    rating: 50,
  })
})
test('armour, piercing, escalating injury, treatment and dying checks', () => {
  const s = getStitch()
  expect(incoming(s, 1, false).changes).toEqual({})
  expect(incoming(s, 3, true).changes).toEqual({
    damage: 3,
    stress: 1,
    infection: true,
    treated: false,
    woundCount: 1,
    actionOwed: true,
  })
  Object.assign(s, incoming(s, 3, false).changes)
  expect(s.damage).toBe(2)
  expect(s.infection).toBe(true)
  s.treated = true
  Object.assign(s, incoming(s, 3, false).changes)
  expect(s).toMatchObject({ stress: 1, damage: 3, treated: false })
  Object.assign(s, incoming(s, 2, false).changes)
  expect(s).toMatchObject({ stress: 2, damage: 4, dyingSuccess: 0, dyingFailure: 0 })
  const dying = actions(s).specials[0]
  expect(resolveTest(s, dying, 'normal', [100]).changes).toEqual({ dyingFailure: 2 })
  expect(resolveTest(s, dying, 'normal', [11]).changes).toEqual({ dyingSuccess: 2 })
  s.dyingFailure = 2
  expect(resolveTest(s, dying, 'normal', [88]).changes).toEqual({ dyingFailure: 3 })
  s.dyingFailure = 3
  expect(() => resolveTest(s, dying, 'normal', [1])).toThrow()
  expect(incoming(s, 1, true).next).toBe(5)
  expect(() => incoming(s, 6, false)).toThrow()
})
test('H2 · injury and trauma block ordinary tests but preserve the required recovery test', () => {
  const live = getStitch()
  const sword = actions(live).attacks[0]
  for (const state of [
    { damage: 4, stress: 0 },
    { damage: 5, stress: 0 },
    { damage: 0, stress: 5 },
  ]) {
    Object.assign(live, state)
    const html = renderToStaticMarkup(
      createElement(CompanySheet, {
        live,
        name: 'Stitch',
        editable: true,
        update: async () => {},
        roll: async () => {},
        magic: async () => false,
        error: () => {},
      }),
    )
    expect(html).not.toContain('bc-tray')
    const dialog = renderToStaticMarkup(
      createElement(RollDialog, {
        s: live,
        soldier: 'Stitch',
        choices: [sword],
        gm: false,
        combat: false,
        cancel: () => {},
        submit: () => {},
      }),
    )
    expect(dialog).toMatch(/<button[^>]+class="bc-primary"[^>]*disabled/)
    expect(() => resolveTest(live, sword, 'normal', [30])).toThrow()
  }
  const power = actions(live).checks.find((t) => t.id === 'power')!
  expect(resolveTest(live, power, 'normal', [10]).ok).toBe(true)
  Object.assign(live, { damage: 4, stress: 0, unconscious: true })
  const luck = actions(live).specials[0]
  expect(resolveTest(live, luck, 'normal', [20]).changes).toEqual({ dyingSuccess: 1 })
  live.damage = 5
  expect(() => resolveTest(live, luck, 'normal', [20])).toThrow('Slain')
})
test('H5 · Toughened stops escalation but only full protection preserves treatment', () => {
  const s = newSoldier(shared(example(false, { feat: 94, special: 'Spear' })))
  Object.assign(s, { damage: 2, treated: true })
  expect(incoming(s, 1, false).changes).toEqual({})
  expect(incoming(s, 1, true).changes).toEqual({ treated: false, actionOwed: true })
})
test('observer view is read only and imported text stays inert', () => {
  const live = getStitch()
  live.enlistment.flaws[0].effect = '<img src=x onerror="alert(1)">'
  const html = renderToStaticMarkup(
    createElement(CompanySheet, {
      live,
      name: 'Stitch',
      editable: false,
      update: async () => {},
      roll: async () => {},
      magic: async () => false,
      error: () => {},
    }),
  )
  expect(html).toContain('Read only')
  expect(html).not.toContain('<img')
  expect(html).toContain('&lt;img')
  expect(html).toMatch(/<button[^>]+class="bc-action"[^>]*disabled[^>]+aria-haspopup="dialog"/)
  expect(html).not.toContain('Roll d100')
  expect(html).not.toContain('Melee · Melee')
})

test('the pop-up groups attacks without losing any grip, throw or damage rule', () => {
  const s = newSoldier(shared(example(false, { weapon: 'Battleaxe', special: 'Spear', feat: 94 })))
  const { attacks } = actions(s)
  const groups = weaponGroups(attacks)
  expect(groups.map(([t]) => t.name).sort()).toEqual(['Battleaxe', 'Dagger', 'Spear', 'Unarmed'])
  expect(
    groups
      .flat()
      .map((t) => t.id)
      .sort(),
  ).toEqual(attacks.map((t) => t.id).sort())
  const [one, two] = groups.find(([t]) => t.name === 'Battleaxe')!
  expect(one.detail).toBe('One hand')
  expect(() => sheetPlan(s, one, { feat: 'Heft' })).toThrow()
  expect(sheetDamage(s, one)).toBe('Maimed')
  const { test, mode, net } = sheetPlan(s, two, { feat: 'Heft' })
  expect(sheetDamage(s, test)).toBe('Dying')
  expect(sheetDamage(s, test, true)).toBe('Slain')
  expect(resolveTest(s, test, mode, [42], net).hints.join(' ')).toContain('Dying before armour')
  expect(resolveTest(s, test, mode, [82], net).changes.stress).toBe(1)
  expect(groups.find(([t]) => t.name === 'Spear')).toHaveLength(4)
  expect(groups.find(([t]) => t.name === 'Dagger')).toHaveLength(2)
})
