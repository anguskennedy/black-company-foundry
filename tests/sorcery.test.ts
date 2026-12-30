import { test, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { shared } from '../src/files'
import { example } from './fixtures'
import { newSoldier, readSoldier, incoming } from '../foundry/play'
import {
  plan,
  resolveMagic,
  magicTest,
  basic,
  interrupt,
  psychicBlocked,
  type Choices,
  type Action,
} from '../foundry/sorcery'
import { Spellbook } from '../foundry/spellbook'
import { spells } from '../src/rules/spells'

const file = shared(example(true))
const flint = () => newSoldier(readSoldier(JSON.stringify(file)))
const fire = 'blast-fire'
const blast = { ...basic, ingredient: true, exertion: true, spend: { damage: 1, range: 1 } }
const req = (id = fire, choices: Choices = basic, action: Action = 'cast') => ({
  id,
  choices,
  action,
})

test('Flint has ten learned spells and each unmodified spell works automatically out of danger', () => {
  const s = flint()
  expect([s.enlistment.nickname, s.skills.power.rating, s.worn]).toEqual(['Flint', 60, false])
  expect(s.enlistment.spells).toHaveLength(10)
  for (const { id } of s.enlistment.spells) {
    expect(magicTest(s, req(id)).test).toBeUndefined()
    expect(resolveMagic(s, req(id)).outcome).toContain('No roll')
  }
  expect(() => resolveMagic(s, req('hold'))).toThrow('learned')
  expect(() => resolveMagic(s, req(), [42])).toThrow('No roll')
  expect(() => resolveMagic(newSoldier(shared(example())), req())).toThrow()
  const html = renderToStaticMarkup(
    createElement(Spellbook, { s, disabled: true, save: () => {}, run: () => {} }),
  )
  expect(html).toContain('20 yd · Wounded')
  expect(html).toContain('Scrying')
  expect(html).toMatch(/<button[^>]+class="bc-primary"[^>]*disabled/)
})

test('Flint guide example · 42 succeeds and 73 loses control with no second stress choice', () => {
  const s = flint()
  expect(plan(s, fire, blast)).toMatchObject({
    earned: 2,
    used: 2,
    casting: '1 action',
    reach: '20 yd',
    errors: [],
  })
  const ok = resolveMagic(s, req(fire, blast), [42])
  expect(ok.lines.join(' ')).toContain('Wounded through armour')
  expect(ok.changes).toEqual({ spent: [fire] })
  const fail = resolveMagic(s, req(fire, blast), [73], true)
  expect(fail.offer).toBe(false)
  expect(fail.outcome).toContain('awry')
  expect(fail.changes).toEqual({ spent: [fire], stress: 1, 'skills.power.advancement': true })
  expect(resolveMagic(s, req(fire, blast, 'abandon')).changes).toEqual({ stress: 1 })
  expect(s.enlistment.spells[0].outOfIngredients).toBe(false)
})

test('ordinary loss of control offers a decision, criticals and voluntary stress limit it', () => {
  const s = flint()
  const r = req(fire, { ...basic, pressure: true, subtle: true })
  expect(resolveMagic(s, r, [73]).offer).toBe(true)
  expect(resolveMagic(s, r, [73], true)).toMatchObject({
    outcome: 'Control regained',
    changes: { stress: 1 },
  })
  expect(resolveMagic(s, r, [77], true)).toMatchObject({ offer: false, changes: { stress: 1 } })
  expect(resolveMagic(s, req(fire, blast), [100])).toMatchObject({
    offer: false,
    changes: { stress: 2 },
  })
  expect(resolveMagic(s, req(fire, { ...blast, pressure: true, subtle: true }), [11]).outcome).toBe(
    'Controlled',
  )
  expect(() => magicTest(s, req(fire, { ...blast, mode: 'edge' }))).toThrow('voluntary')
  s.stress = 2
  expect(resolveMagic(s, r, [73]).offer).toBe(false)
  expect(resolveMagic(s, r, [11]).changes.stress).toBe(1)
  s.conditions.Sick = true
  expect(magicTest(s, req()).mode).toBe('snag')
  expect(resolveMagic(s, req(), [56, 73]).changes).toEqual({})
  expect(resolveMagic(s, r, [11, 22]).changes).toEqual({})
  expect(resolveMagic(s, req(), [55, 100]).changes.stress).toBe(3)
  s.stress = 4
  expect(() => magicTest(s, req(fire, blast))).toThrow('Broken')
  expect(resolveMagic(s, r, [73, 99]).changes.stress).toBeUndefined()
})

test('equipment, injuries, speech, and spell-specific exceptions', () => {
  const s = flint()
  for (const restriction of [
    { worn: true },
    { shield: true },
    { damage: 3, injuries: ['Right arm'] },
  ]) {
    const enc = { ...s, ...restriction }
    expect(() => magicTest(enc, req())).toThrow('Gestures')
    expect(magicTest(enc, req('sense')).test).toBeUndefined()
    expect(
      magicTest(enc, req(fire, { ...basic, ingredient: true, spend: { gestures: 1 } })).test
        ?.rating,
    ).toBe(60)
    expect(() => plan(enc, 'dampening-fire', { ...basic, spend: { gestures: 1 } })).toThrow()
  }
  s.enlistment.flaws.push({ id: 'mute', name: 'Mute', effect: 'Mute', choices: [] })
  expect(() => magicTest(s, req())).toThrow('Mute')
  expect(() => plan(s, fire, { ...basic, spend: { words: 1 } })).toThrow()
  expect(plan(s, 'charm', { ...basic, time: 1, spend: { words: 1 } }).errors).toEqual([])
  expect(() => magicTest(s, req('resistance'))).toThrow('Mute')
})

test('spending, radius scales and timing follow spell baselines', () => {
  const s = flint()
  const c = { ...basic, time: 3, spend: { area: 3 } }
  expect(plan(s, fire, { ...c, spend: { area: 2 } })).toMatchObject({
    target: '2 yd radius',
    casting: '10 minutes',
    used: 3,
    errors: [],
  })
  expect(plan(s, 'dampening-fire', c).target).toBe('4 yd radius')
  expect(plan(s, 'wind-talent', c).target).toBe('10 yd radius')
  expect(plan(s, 'sense', c).target).toBe('500 yd radius')
  expect(
    plan(s, 'scrying', { ...basic, ingredient: true, time: 2, spend: { range: 2, area: 1 } }),
  ).toMatchObject({ reach: '500 yd', target: '20 yd radius', errors: [] })
  expect(() => magicTest(s, req('scrying', c))).toThrow('ingredient')
  expect(() => magicTest(s, req(fire, { ...basic, spend: { area: 1 } }))).toThrow('Need 2')
  expect(() => magicTest(s, req(fire, { ...basic, ingredient: true }))).toThrow('Spend 1')
  expect(() => magicTest(s, req(fire, { ...basic, spend: { damage: -1 } }))).toThrow()
  expect(resolveMagic(s, req(fire, { ...basic, unseen: true })).outcome).toContain('awry')
  expect(resolveMagic(s, req('scrying', { ...basic, unseen: true, link: true })).outcome).toContain(
    'No roll',
  )
  for (const sp of spells)
    expect(plan({ ...s, enlistment: { ...s.enlistment, spells: [sp] } }, sp.id).errors).toEqual([])
})

test('preparation preserves augmented effects through reload. Release and cancel cost no extra roll or ingredient', () => {
  const s = flint()
  const r = req(fire, blast, 'prepare')
  const done = resolveMagic(s, r, [42])
  expect(done.changes).toMatchObject({ stress: 1, spent: [fire], prepared: [{ id: fire }] })
  const live = JSON.parse(JSON.stringify({ ...s, ...done.changes }))
  expect(() => magicTest(live, r)).toThrow('prepared')
  const release = resolveMagic(live, req(fire, basic, 'release'))
  expect(release.lines.join(' ')).toContain('Wounded through armour')
  expect(release.changes).toEqual({ stress: 0, prepared: [] })
  expect(resolveMagic(live, req(fire, basic, 'cancel')).changes).toEqual({
    stress: 0,
    prepared: [],
  })
  expect(resolveMagic(live, req(fire, basic, 'sleep')).changes).toEqual({ prepared: [] })
  expect(() => resolveMagic(s, req(fire, basic, 'release'))).toThrow()
  expect(() => magicTest(s, req('resistance', basic, 'prepare'))).toThrow('10 minutes')
  expect(() =>
    magicTest(s, req(fire, { ...basic, time: 4, spend: { damage: 4 } }, 'prepare')),
  ).toThrow('10 minutes')
  expect(resolveMagic(s, r, [73]).changes).not.toHaveProperty('prepared')
  expect(magicTest(s, req('sense', basic, 'prepare')).test?.skill).toBe('power')
})

test('concentration ends on casting, damage and unconsciousness. Ritual stress is returned exactly once', () => {
  const s = flint()
  Object.assign(s, resolveMagic(s, req('sense', basic, 'prepare'), [42]).changes)
  Object.assign(s, resolveMagic(s, req('resistance')).changes)
  expect(s.focus.id).toBe('resistance')
  expect(s.stress).toBe(2)
  expect(interrupt(s, incoming(s, 3, true).changes)).toMatchObject({
    damage: 3,
    stress: 2,
    focus: { id: '' },
  })
  expect(interrupt(s, {}, true)).toMatchObject({ stress: 1, prepared: [], focus: { id: '' } })
  expect(resolveMagic(s, req(fire, basic, 'end')).changes).toMatchObject({
    stress: 1,
    focus: { id: '' },
  })
  expect(resolveMagic(s, req()).changes).toMatchObject({ stress: 1, focus: { id: '' } })
  Object.assign(s, resolveMagic(s, req('sense', basic, 'release')).changes)
  expect(s.focus.id).toBe('sense')
  expect(s.stress).toBe(0)
  expect(interrupt(s)).toEqual({ focus: { id: '', details: '' } })
})

test('B11 · a Company victory offers a scrounging Edge until the next resolved test', () => {
  const s = flint()
  s.spent = [fire]
  s.battleEdge = true
  const take = req(fire, { ...basic, mode: 'edge' }, 'scrounge')
  const decline = req(fire, basic, 'scrounge')
  expect(
    renderToStaticMarkup(
      createElement(Spellbook, {
        s,
        disabled: false,
        save: () => {},
        run: () => {},
      }),
    ),
  ).toContain('Company victory')
  expect(magicTest(s, take).mode).toBe('edge')
  expect(() => resolveMagic(s, take, [])).toThrow()
  expect(s).toMatchObject({ spent: [fire], stress: 0, battleEdge: true })
  expect(resolveMagic(s, take, [86, 21]).changes).toEqual({ spent: [], battleEdge: false })
  expect(resolveMagic(s, decline, [86]).changes).toEqual({ battleEdge: false })
  Object.assign(s, resolveMagic(s, take, [86, 83]).changes)
  expect(s).toMatchObject({ spent: [fire], stress: 1, battleEdge: false })
  expect(magicTest(s, take).mode).toBe('normal')
})
test('B11 · Lucky, Trick Bag and victory give a free scrounging Edge even when Broken', () => {
  const s = flint()
  s.spent = [fire]
  s.seasoned = true
  s.serviceFeats = ['Initiate', 'Lucky', 'Trick Bag'].map((name) => ({
    name,
    id: name,
    effect: '',
    choices: [],
  }))
  const take = req(fire, { ...basic, mode: 'edge' }, 'scrounge')
  expect(magicTest(s, take).mode).toBe('edge')
  s.stress = 4
  expect(magicTest(s, take).mode).toBe('normal')
  s.battleEdge = true
  expect(magicTest(s, take).mode).toBe('free')
  expect(resolveMagic(s, take, [86, 83]).changes).toEqual({ battleEdge: false })
})
test('spell modifiers affect just the current control or ingredient roll', () => {
  const s = flint()
  const choices = { ...basic, adjust: 1 }
  expect(magicTest(s, req(fire, choices)).test).toBeUndefined()
  expect(magicTest(s, req(fire, { ...choices, pressure: true })).mode).toBe('edge')
  const prepared = resolveMagic(s, req(fire, { ...choices, adjust: 3 }, 'prepare'), [25, 30])
  expect(JSON.parse(prepared.changes.prepared![0].formula!)).not.toHaveProperty('adjust')
  s.spent = [fire]
  const search = req(fire, { ...basic, adjust: -1, mode: 'pay' }, 'scrounge')
  expect(resolveMagic(s, search, [40]).changes.stress).toBe(1)
  expect(magicTest(s, req(fire, { ...search.choices, adjust: -3 }, 'scrounge')).mode).toBe('snag')
})
test('one ingredient per spell, Luck resupply, and exhaustion are independent', () => {
  const s = flint()
  Object.assign(s, resolveMagic(s, req(fire, blast), [42]).changes)
  expect(() => magicTest(s, req(fire, blast))).toThrow('ingredient')
  const refill = req(fire, basic, 'scrounge')
  expect(magicTest(s, refill).test?.rating).toBe(50)
  expect(resolveMagic(s, refill, [73]).changes).toEqual({})
  expect(resolveMagic(s, refill, [50]).changes).toEqual({ spent: [] })
  const c = req('sense', { ...basic, exhaust: true, spend: { area: 1 } })
  expect(resolveMagic(s, c, [42]).changes['conditions.Exhausted']).toBe(true)
  s.conditions.Exhausted = true
  expect(resolveMagic(s, c, [42, 73]).changes).toMatchObject({ 'conditions.Sick': true })
  expect(psychicBlocked(s)).toBe(true)
  expect(() => resolveMagic(s, req(fire, basic, 'sense'))).toThrow('dulled')
})

test('T2 · three Snags force the worse result, and a pending Edge cancels one first', () => {
  const s = flint()
  s.conditions.Exhausted = s.conditions.Sick = true
  s.stress = 4
  const force = { ...basic, pressure: true }
  const check = () => plan(s, fire, force)
  expect(check().options).toEqual(['snag'])
  for (const mode of ['normal', 'free', 'pay', 'edge'] as const)
    expect(() => magicTest(s, req(fire, { ...force, mode }))).toThrow()
  expect(resolveMagic(s, req(fire, force), [21, 86]).awry).toBe(true)
  s.stress = 0
  s.approach = { carry: 1, revision: 3 }
  expect(check()).toMatchObject({ net: -1, options: ['snag', 'pay'] })
  s.conditions.Sick = s.conditions.Exhausted = false
  expect(check().options).toEqual(['edge', 'normal'])
  expect(plan(s, fire).test).toBeUndefined()
  s.approach.carry = -1
  expect(check().mode).toBe('snag')
})
