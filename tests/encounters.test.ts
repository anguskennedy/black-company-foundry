import { test, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { shared } from '../src/files'
import { example } from './fixtures'
import { actions, newSoldier, resolveTest, sheetPlan, snags, testBlock } from '../foundry/play'
import { canRetry } from '../foundry/play'
import { traitTests, relief, circumstances } from '../foundry/traits'
import {
  advance,
  move,
  start,
  unit,
  turn,
  resolve,
  preview,
  options,
  referee,
  type Roster,
  type Fight,
} from '../foundry/skirmish'
import { BattleSheet } from '../foundry/battle-sheet'
import { Orders } from '../foundry/orders'
import { setObjective, standard, type Criterion } from '../foundry/objectives'
import { basic, resolveMagic } from '../foundry/sorcery'
const recruit = (extra: Record<string, string | number> = {}) =>
  newSoldier(
    shared(example(false, { nickname: 'Reed', special: 'Hunting bow', feat: 63, ...extra })),
  )
const actor = (name: string, choices: string[] = []) => ({
  name,
  id: name.toLowerCase().replaceAll(' ', '-'),
  choices,
  effect: 'Test trait',
})
function fresh(s = recruit()) {
  const guard = { profile: 'heavy' as const, damage: 0, notes: '', retreated: false }
  const r: Roster = {
    pc: { reed: s },
    npc: {
      a: { ...guard },
      b: { ...guard },
      ally: { ...guard },
      crowd: { ...guard },
      late: { ...guard },
    },
    names: {
      reed: 'Reed',
      a: 'Guard',
      b: 'Guard · 2',
      ally: 'Guide',
      crowd: 'Villager',
      late: 'Scout',
    },
  }
  const f = start(r)
  unit(f, 'ally').side = 'company'
  unit(f, 'crowd').side = 'neutral'
  unit(f, 'late').side = 'reserve'
  const change = (rule: Criterion, goal = 2) =>
    setObjective(
      f,
      { ...standard, rule, name: 'Take prisoners', detail: 'Escort them alive' },
      goal,
    )
  change('manual')
  return { r, f, s, change }
}
const sword = { ...move, pc: 'reed', foe: 'a', distance: 5, action: 'weapon-sword', edge: false }
const bow = { ...sword, action: 'weapon-hunting-bow' }
function render(f: Fight, r: Roster) {
  return renderToStaticMarkup(
    createElement(BattleSheet, {
      name: 'Quarry',
      r,
      f,
      gm: true,
      owned: [],
      undo: false,
      images: {},
      distances: {},
      open: () => {},
      error: () => {},
      run: async () => {},
    }),
  )
}
test('setup offers sides, independent actors and an explicit objective', () => {
  const html = renderToStaticMarkup(
    createElement(Orders, {
      scene: 'Quarry',
      candidates: [
        {
          id: 'a',
          kind: 'Heavy infantry',
          name: 'Town guard',
          img: 'guard.svg',
          side: 'opposition',
          existing: false,
          shared: true,
        },
      ],
      save: async () => {},
      cancel: () => {},
      error: () => {},
    }),
  )
  for (const text of [
    'Resolution',
    'GM decides',
    'Reserve',
    'Neutral',
    'Exclude',
    'Unlink Town guard',
    'Start encounter',
  ])
    expect(html).toContain(text)
})
test('a squad can succeed, fail or abandon an objective independently of combat', () => {
  const { f, r, change } = fresh()
  expect(render(f, r)).toContain('Escort them alive')
  expect(options(f, r, 'reed', 'ally')).toEqual([])
  expect(options(f, r, 'reed', 'crowd')).toEqual([])
  const hit = resolve(f, r, sword, [20, 24])
  expect(hit.fight.hits).toBe(0)
  expect(hit.changes.a.damage).toBe(3)
  expect(hit.changes.b).toBeUndefined()
  r.npc.a.damage = 3
  r.npc.b.retreated = true
  expect(turn(f, r).result).toBe('')
  expect(render(f, r)).toContain('Test a skill')
  const test = { ...sword, foe: 'reed', action: 'task', skill: 'stealth' }
  expect(preview(f, r, test).mode).toBe('snag')
  expect(resolve(f, r, test, [21, 25]).fight.hits).toBe(0)
  for (const result of ['Defeat', 'Abandoned', 'Victory'] as const) {
    f.objective!.result = result
    expect(turn(f, r).phase).toBe(result)
    expect(render(f, r)).not.toMatch(/road is open|Break the line|Cinder Ford/)
  }
  change('eliminate')
  expect(turn(f, r).phase).toBe('Victory')
  change('progress')
  expect(turn(f, r).result).toBe('')
  f.hits = 2
  expect(turn(f, r).result).toBe('Victory')
  change('rounds', 1)
  expect(f.hits).toBe(0)
  f.units.forEach((u) => (u.spent = true))
  expect(turn(advance(f, r).fight, r).result).toBe('Victory')
  expect(() => change('attacks', 0)).toThrow()
})
test('NPC-only rulings work, allies have their own allowance and reserves stay untouched', () => {
  const { f, r } = fresh()
  unit(f, 'reed').side = 'reserve'
  expect(turn(f, r)).toMatchObject({ guards: 1, alliedGuards: 1, waiting: ['a', 'b', 'ally'] })
  expect(render(f, r)).toContain('Record a table ruling')
  const m = { actor: 'ally', target: 'a', action: 'hit' as const, severity: 3, piercing: false }
  const result = referee(f, r, m)
  expect(result.changes.a.damage).toBe(2)
  expect(result.fight.alliedGuards).toBe(0)
  expect(turn(result.fight, r).guards).toBe(1)
  expect(() => referee(f, r, { ...m, target: 'crowd' })).toThrow()
  expect(() => referee(f, r, { ...m, target: 'late' })).toThrow()
  expect(() => referee(result.fight, r, m)).toThrow()
})
test('opposing soldiers use their own momentum and cannot score Company hits or treat opponents', () => {
  const { f, r, change } = fresh()
  change('attacks')
  r.pc.reed.enlistment.feats = []
  unit(f, 'reed').side = 'opposition'
  expect(options(f, r, 'reed', 'a')).toEqual([])
  const hit = resolve(f, r, { ...sword, foe: 'ally' }, [12, 21])
  expect(hit.fight).toMatchObject({ hits: 0, otherMomentum: true, momentum: false })
  unit(f, 'reed').side = 'company'
  expect(resolve(f, r, sword, [12, 21]).fight.hits).toBe(1)
})
test('Nervous, One Eye, Incompetent and Lucky use the same tests as the sheet', () => {
  const s = recruit({ flaw: 77, feat: 48 })
  const alert = actions(s).checks.find((a) => a.id === 'alertness')!
  expect(resolveTest(s, alert, 'normal', [90]).changes).toMatchObject({
    stress: 1,
    'skills.alertness.advancement': true,
  })
  expect(resolveTest(s, alert, 'normal', [21]).changes.stress).toBeUndefined()
  expect(() => resolveTest(s, alert, 'edge', [80, 81])).toThrow('one stress')
  expect(
    sheetPlan(
      s,
      actions(s).checks.find((t) => t.id === 'luck')!,
    ).mode,
  ).toBe('edge')
  s.enlistment.flaws.push(actor('Incompetent'), actor('One Eye'), actor('Bad Sight'))
  expect(snags(s, 'craft')).toContain('Incompetent')
  expect(snags(s, 'craft', true)).toEqual([])
  const { r, f } = fresh(s)
  expect(preview(f, r, { ...bow, distance: 20 }).net).toBe(-3)
  expect(preview(f, r, { ...bow, distance: 20, stance: 'called' }).errors.join(' ')).toContain(
    'existing Snag',
  )
})
test('Stitches uses Craft, including advancement on failure and one combat stress', () => {
  const { r, s } = fresh(recruit({ feat: 79 }))
  r.pc.patient = recruit()
  r.pc.patient.damage = 2
  r.names.patient = 'Moss'
  const f = start(r)
  const aid = { ...sword, action: 'aid-craft', patient: 'patient', distance: 1 }
  expect(preview(f, r, aid).test?.rating).toBe(s.skills.craft.rating)
  const miss = resolve(f, r, aid, [91])
  expect(miss.changes.reed).toMatchObject({ stress: 1, 'skills.craft.advancement': true })
  expect(miss.changes.patient.treated).toBe(true)
  s.enlistment.feats = []
  expect(() => preview(f, r, aid)).toThrow()
})
test('situations are conditional, cannot be spoofed and report the imported Specialist choice', () => {
  const s = recruit()
  s.enlistment.feats = [actor('Haggler'), actor('Specialist', ['Insight', 'Accounts'])]
  s.enlistment.flaws = [actor('Gullible'), actor('Sour')]
  const insight = actions(s).checks.find((t) => t.id === 'insight')!
  expect(circumstances(s, insight)).toHaveLength(3)
  expect(sheetPlan(s, insight, { context: ['Haggler', 'Gullible'] }).mode).toBe('normal')
  const p = sheetPlan(s, insight, { feat: 'Specialist' })
  expect(p.mode).toBe('edge')
  expect(resolveTest(s, p.test, p.mode, [89, 91]).changes.stress).toBe(1)
  expect(() => sheetPlan(s, insight, { context: ['Etiquette'] })).toThrow()
  expect(() => sheetPlan(s, actions(s).checks[0], { feat: 'Specialist' })).toThrow()
})
test('daily feats share one use across skills, Phobia tests Command, Sick blocks flaw relief', () => {
  const s = recruit()
  s.enlistment.feats = [actor('Storyteller'), actor('Linguist')]
  s.enlistment.flaws = [actor('Phobia', ['Fire']), actor('Curious')]
  const [story, lore, language, fear] = traitTests(s)
  Object.assign(s, resolveTest(s, story, 'normal', [92]).changes)
  expect(testBlock(s, lore, 'normal')).toContain('today')
  expect(s.stress).toBe(1)
  expect(relief(s, 'Curious')).toEqual({ stress: 0 })
  expect(fear.detail).toContain('Fire')
  expect(resolveTest(s, fear, 'normal', [94]).changes.stress).toBe(2)
  expect(resolveTest(s, language, 'normal', [15]).changes.stress).toBe(2)
  s.conditions.Sick = true
  expect(() => relief(s, 'Curious')).toThrow()
})
test('Stubborn retries only a failed skill, preserves the first cost and resolves damage once', () => {
  const { r, f, s } = fresh(recruit({ feat: 88 }))
  const failed = [15, 95]
  const hit = resolve(f, r, sword, [20, 25], false, failed)
  expect(hit.changes.reed).toMatchObject({ stress: 1, 'skills.melee.advancement': true })
  expect(hit.changes.reed.damage).toBeUndefined()
  expect(hit.lines.join(' ')).toContain('Stubborn')
  expect(() => resolve(f, r, sword, [15, 20], false, [20, 21])).toThrow('Stubborn')
  const swordTest = actions(s).attacks[0]
  expect(resolveTest(s, swordTest, 'edge', [20, 26], undefined, [96, 97]).changes.stress).toBe(2)
  s.stress = 1
  expect(canRetry(s, swordTest, 'edge', [91, 96])).toBe(false)
  expect(canRetry(s, actions(s).checks[12], 'normal', [96])).toBe(false)
  const caster = newSoldier(shared(example(true)))
  caster.enlistment.feats.push(actor('Stubborn'))
  const result = resolveMagic(
    caster,
    { id: 'blast-fire', action: 'cast', choices: { ...basic, pressure: true } },
    [23],
    false,
    [93],
  )
  expect(result.changes.stress).toBe(1)
  expect(result.awry).toBe(false)
})
test('Rapid Shot allows only the same weapon, consumes ammunition, and cannot chain', () => {
  const { r, f, s } = fresh()
  const hit = resolve(f, r, bow, [20, 25])
  expect(hit.fight.bonus).toBe('reed')
  expect(options(hit.fight, r, 'reed', 'b').map((a) => a.key)).toEqual([bow.action, 'decline'])
  const second = resolve(hit.fight, r, { ...bow, foe: 'b' }, [19, 22])
  expect(unit(second.fight, 'reed')).toMatchObject({ shots: 2, used: ['Rapid Shot'] })
  expect(second.fight.attacks).toEqual({ hit: 2, miss: 0 })
  expect(second.fight.bonus).toBe('')
  expect(unit(resolve(hit.fight, r, { ...bow, action: 'decline' }, []).fight, 'reed').shots).toBe(1)
  s.stress = 4
  expect(resolve(f, r, bow, [20, 25]).fight.bonus).toBe('')
  s.stress = 0
  unit(f, 'reed').shots = 19
  expect(resolve(f, r, bow, [20, 25]).fight.bonus).toBe('')
})
test('Mayhem and Rapid Reload respect grips, stress, reload and one use per round', () => {
  const { r, f } = fresh(recruit({ special: 'Halberd', feat: 52 }))
  const m = { ...sword, action: 'weapon-halberd' }
  expect(resolve(f, r, sword, [10, 15]).fight.bonus).toBe('')
  const hit = resolve(f, r, m, [10, 15])
  expect(options(hit.fight, r, 'reed', 'b').map((a) => a.key)).toEqual([
    'weapon-halberd',
    'weapon-unarmed',
    'decline',
  ])
  const miss = resolve(hit.fight, r, { ...m, foe: 'b' }, [90, 91])
  expect(miss.changes.reed).toMatchObject({ stress: 1, damage: 2 })
  expect(unit(miss.fight, 'reed').used).toEqual(['Mayhem'])
  expect(miss.fight.attacks).toEqual({ hit: 1, miss: 1 })
  r.pc.reed = recruit({ special: 'Crossbow', feat: 59 })
  const cross = { ...sword, action: 'weapon-crossbow', feat: 'Rapid Reload', pay: true }
  expect(preview(f, r, cross).mode).toBe('snag')
  const shot = resolve(f, r, cross, [92, 93])
  expect(unit(shot.fight, 'reed')).toMatchObject({ reload: 0, shots: 1 })
  expect(shot.changes.reed.stress).toBe(1)
})
test('Nimble lasts until the next action, Resilient can save a turn and Riposte is limited', () => {
  const { r, f, s } = fresh(recruit({ feat: 56 }))
  const hit = resolve(f, r, { ...sword, feat: 'Nimble' }, [10, 15])
  expect(unit(hit.fight, 'reed').nimble).toBe(true)
  hit.fight.pending = 'b'
  expect(preview(hit.fight, r, { ...sword, foe: 'b', action: 'take' }).incomingStep(false)).toBe(2)
  hit.fight.pending = ''
  unit(hit.fight, 'reed').spent = false
  expect(unit(resolve(hit.fight, r, { ...sword, action: 'pass' }).fight, 'reed').nimble).toBe(false)
  s.enlistment.feats = [actor('Resilient'), actor('Riposte')]
  s.damage = 1
  const saved = resolve(f, r, { ...sword, action: 'resist-stun' }, [12])
  expect(saved.changes.reed.damage).toBe(0)
  expect(unit(saved.fight, 'reed').spent).toBe(false)
  s.damage = 0
  f.pending = 'a'
  const counter = resolve(f, r, { ...sword, action: 'riposte-weapon-sword' }, [19])
  expect(counter.changes.a.damage).toBe(3)
  counter.fight.pending = 'b'
  expect(options(counter.fight, r, 'reed', 'b').some((a) => a.key.startsWith('riposte'))).toBe(
    false,
  )
})
test('weapon feats substitute the correct skill, raise damage and reject unavailable combinations', () => {
  const { r, f, s } = fresh(recruit({ special: 'Sling', feat: 1 }))
  s.enlistment.feats.push(
    ...['Heavy Hitter', 'Scrapper', 'Vicious Fighter', 'Dual Weapons'].map((n) => actor(n)),
  )
  expect(preview(f, r, { ...sword, feat: 'Heavy Hitter' }).test?.skill).toBe('strength')
  const fist = { ...sword, action: 'weapon-unarmed' }
  expect(preview(f, r, { ...fist, feat: 'Scrapper' }).test?.skill).toBe('agility')
  expect(preview(f, r, { ...fist, feat: 'Vicious Fighter' }).inflict(false)).toBe(
    preview(f, r, fist).inflict(false) + 1,
  )
  expect(preview(f, r, { ...sword, feat: 'Dual Weapons' }).test?.extraDamage).toBe(1)
  expect(
    preview(f, r, { ...sword, action: 'weapon-sling', feat: 'Catch This!' }).test?.extraDamage,
  ).toBe(1)
  expect(() => preview(f, r, { ...sword, feat: 'Catch This!' })).toThrow()
})

test('custom NPC weapons, Cautious and Vulnerable apply only to that token', () => {
  const { f, r } = fresh()
  Object.assign(r.npc.a, {
    customName: 'Boatman',
    customTraits: ['Cautious', 'Aggressive'],
    customWeapons: [
      { name: 'Oar', hit: 3, crit: 4 },
      { name: 'Stone', hit: 2, crit: 3, range: 12 },
    ],
  })
  f.pending = 'a'
  const p = preview(f, r, { ...sword, action: 'take' })
  expect(p.arm).toMatchObject({ name: 'Oar', hit: 2, crit: 3 })
  expect(preview(f, r, { ...sword, action: 'take', arm: 1 }).arm.hit).toBe(2)
  expect(render(f, r)).toContain('Boatman')
  f.pending = ''
  expect(resolve(f, r, sword, [23]).changes.a.damage).toBe(2)
  r.npc.a.customTraits = ['Vulnerable', 'Guarded']
  expect(resolve(f, r, sword, [23]).changes.a.damage).toBe(4)
  expect(preview(f, r, { ...sword, foe: 'b' }).arm.name).toBe('Sword')
})
test('ranged-only profiles can counter a melee attack unarmed without changing the template', () => {
  const { f, r } = fresh(recruit({ special: 'Spear' }))
  r.npc.a.customName = 'Archer'
  r.npc.a.customTraits = ['Aggressive']
  r.npc.a.customWeapons = [{ name: 'Bow', hit: 3, crit: 4, range: 60 }]
  const p = preview(f, r, { ...sword, arm: 1 })
  expect(p.errors).toEqual([])
  expect(p.arm).toMatchObject({ name: 'Unarmed', hit: 1, crit: 3 })
  expect(render(f, r)).toContain('automatic unarmed hit')
  expect(r.npc.a.customWeapons).toHaveLength(1)
})

test('a GM ruling applies morale only to active allies of a fallen or retreating NPC', () => {
  const { f, r } = fresh()
  unit(f, 'reed').side = 'reserve'
  for (const k of ['ally', 'crowd', 'late', 'b']) r.npc[k].profile = 'watch'
  const hit = { actor: 'ally', target: 'a', action: 'hit' as const, severity: 3, piercing: true }
  expect(referee(f, r, hit).changes).toEqual({ a: { damage: 3 }, b: { retreated: true } })
  const withdraw = { ...hit, action: 'retreat' as const, actor: 'a' }
  expect(referee(f, r, withdraw).changes).toEqual({ a: { retreated: true } })
  for (const k of ['ally', 'crowd', 'late', 'b']) r.npc[k].profile = 'rioter'
  expect(referee(f, r, withdraw).changes).toEqual({
    a: { retreated: true },
    b: { retreated: true },
  })
})

test('a daily benefit reaches only the selected eligible soldiers and requires a new day to repeat', () => {
  const { r, s } = fresh()
  s.enlistment.feats = [actor('Cook')]
  for (const k of ['moss', 'sick', 'other']) {
    r.pc[k] = recruit()
    r.pc[k].stress = 2
    r.names[k] = k
  }
  r.pc.sick.conditions.Sick = true
  const f = start(r)
  const meal = { ...sword, action: 'feat-cook-craft', recipients: ['moss', 'sick'] }
  const result = resolve(f, r, meal, [20])
  expect(result.changes.moss.stress).toBe(1)
  expect(result.changes.sick).toBeUndefined()
  expect(result.changes.other).toBeUndefined()
  expect(result.changes.reed.dailyUses).toEqual(['Cook'])
  expect(() => resolve(f, r, { ...meal, recipients: ['moss', 'moss'] }, [20])).toThrow()
  Object.assign(s, result.changes.reed)
  expect(() => resolve(f, r, meal, [20])).toThrow()
})
