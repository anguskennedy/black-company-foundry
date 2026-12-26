import { expect, test } from 'vitest'
import { example } from './fixtures'
import { addFlaw } from '../foundry/service'
import { shared } from '../src/files'
import { skills } from '../src/rules/tables'
import {
  actions,
  newSoldier,
  diceCount,
  movementLimit,
  resolveTest,
  sheetPlan,
  testBlock,
} from '../foundry/play'
import {
  accept,
  fieldPlan,
  fieldResult,
  initialField,
  marked,
  type Party,
} from '../foundry/campaign'
import {
  newBook,
  approach,
  attempt,
  hazards,
  initialAttempt,
  method,
  objective,
  planAttempt,
  progress,
  scope,
  type Attempt,
} from '../foundry/field'
import {
  advance,
  move,
  referee,
  resolve,
  resolveFalls,
  start,
  type Roster,
} from '../foundry/skirmish'
import { ranks, otherLosses, settleRanks } from '../foundry/ranks'

function setup() {
  const a = newSoldier(shared(example())),
    b = newSoldier(shared(example(true)))
  a.worn = false
  for (const skill of skills) {
    a.skills[skill].rating = 60
    b.skills[skill].rating = 30
  }
  const party: Party = {
    a: { name: 'Stitch', s: a, owned: true, combat: false },
    b: { name: 'Flint', s: b, owned: false, combat: false },
  }
  const book = objective(newBook(), 'Track the deserters', 2)
  const m = { ...initialAttempt, pc: 'a', participants: ['a'] }
  function danger(hazard: string, n: number, p: Partial<Attempt> = {}) {
    const order = { ...m, hazard, skill: hazards[hazard].skill, ...p }
    const plan = planAttempt(newBook(), party, order)
    return attempt(newBook(), party, order, Array(diceCount(plan.mode)).fill(n))
  }
  return { a, b, party, m, book, danger }
}
test('brief, extended and prolonged objectives can be corrected, completed or abandoned', () => {
  expect([1, 2, 4, 5].map(scope)).toEqual(['Brief', 'Extended', 'Extended', 'Prolonged'])
  expect(
    ['stealth', 'lore', 'command', 'power', 'melee', 'agility'].map((k) =>
      method(k as Attempt['skill']),
    ),
  ).toEqual(['Covert', 'Covert', 'Overt', 'Overt', 'Forceful', 'Forceful'])
  const { book, m, party } = setup()
  expect(() => objective(book, 'A second task', 1)).toThrow()
  expect(() => progress(book, 'complete')).toThrow()
  expect(() => progress(book, -1)).toThrow()
  const next = attempt(book, party, m, [11]).book
  expect(next.objective?.progress).toBe(1)
  const done = progress(next, 1)
  expect(() => attempt(done, party, m, [12])).toThrow()
  expect(progress(done, 'complete').objective).toBeNull()
  expect(progress(progress(done, -1), 'abandon').history.at(-1)).toContain('1/2')
  expect(book.objective?.progress).toBe(0)
})
test('best skill is used once, always grants intel and passes an Edge only on success', () => {
  const { book, m, party } = setup()
  const best = approach(book, 'stealth', 'best')
  const unrelated = attempt(best, party, { ...m, skill: 'command' }, [86]).book
  expect(unrelated.objective?.approach).toBe('best')
  const miss = attempt(best, party, m, [81])
  expect(miss.lines.join()).toContain('bonus intelligence')
  expect(miss.book.carry).toBe(0)
  expect(miss.patch['skills.stealth.advancement']).toBe(true)
  const win = attempt(best, party, m, [23])
  expect(win.book.carry).toBe(1)
  expect(win.book.objective?.approach).toBe('ordinary')
  const next = { ...m, pc: 'b', participants: ['b'] }
  expect(planAttempt(win.book, party, next).mode).toBe('edge')
  const second = attempt(win.book, party, next, [82, 23])
  expect(second.book.carry).toBe(0)
  expect(second.book.objective?.progress).toBe(2)
})
test('worst skill risks intelligence and passes a single Snag even across objectives', () => {
  const { book, party, m } = setup()
  const worst = approach(book, 'stealth', 'worst')
  expect(planAttempt(worst, party, m).mode).toBe('snag')
  const win = attempt(worst, party, m, [21, 13])
  expect(win.book.carry).toBe(0)
  expect(win.lines.join()).toContain('unreliable')
  const loss = attempt(worst, party, m, [21, 81])
  expect(loss.book.carry).toBe(-1)
  const result = attempt(
    progress(loss.book, 'abandon'),
    party,
    { ...m, hazard: 'march', skill: 'strength' },
    [23, 81],
  )
  expect(result.patch['conditions.Exhausted']).toBe(true)
  expect(result.book.carry).toBe(0)
})
test('objectives enforce group risk, availability and unique participants', () => {
  const { book, party, m } = setup()
  m.participants.push('b')
  expect(planAttempt(book, party, m).fixed).toBe('Substitute roller')
  expect(attempt(book, party, m, [82]).patch.stress).toBe(1)
  expect(() => planAttempt(book, party, { ...m, participants: ['b'] })).toThrow()
  expect(() => planAttempt(book, party, { ...m, participants: ['a', 'a'] })).toThrow()
  party.b.combat = true
  expect(() => planAttempt(book, party, m)).toThrow(/combat/)
  party.b.combat = false
  party.b.s.unconscious = true
  expect(() => planAttempt(book, party, m)).toThrow()
})
test('hazards require the right skill and one exposed soldier outside combat', () => {
  const { book, party, m } = setup()
  expect(() => planAttempt(book, party, { ...m, hazard: 'poison' })).toThrow()
  expect(() =>
    planAttempt(book, party, { ...m, skill: 'strength', hazard: 'poison', participants: ['b'] }),
  ).toThrow()
  expect(() => planAttempt(book, party, { ...m, hazard: 'constructor' })).toThrow()
  expect(() => planAttempt(book, party, { ...m, adjust: 4 })).toThrow()
  expect(planAttempt(book, party, { ...m, hazard: 'freezing', skill: 'lore' }).outcomes).toEqual([
    'Sick · Wounded',
    'Sick',
    'Exhausted',
    'Unaffected',
  ])
})
const grades = [99, 86, 23, 11]
test.each([
  ['fall10', [3, 2, 1, 0]],
  ['fall20', [4, 3, 2, 1]],
  ['fall30', [5, 4, 3, 2]],
  ['fall40', [5, 5, 4, 3]],
  ['fire', [3, 2, 1, 0]],
  ['major', [4, 3, 2, 1]],
  ['oil', [5, 4, 3, 2]],
  ['drowning', [2, 1, 0, 0]],
  ['crush', [2, 1, 0, 0]],
] as const)('the four %s outcomes match the hazard table', (key, levels) => {
  const { danger } = setup()
  expect(grades.map((n) => danger(key, n).patch.damage ?? 0)).toEqual(levels)
})
test('a conscious Dying soldier keeps preparations but damage still interrupts concentration', () => {
  const { b, danger } = setup()
  b.prepared = [{ id: 'blast-fire', focused: false, details: 'Prepared' }]
  b.focus = { id: 'sense', details: 'Watching' }
  const hit = (die: number) => ({
    ...b,
    ...danger('fall30', die, { pc: 'b', participants: ['b'] }).patch,
  })
  expect(hit(84)).toMatchObject({
    damage: 4,
    unconscious: false,
    prepared: b.prepared,
    focus: { id: '' },
  })
  expect(hit(89)).toMatchObject({ damage: 4, unconscious: true, prepared: [], focus: { id: '' } })
})
test('B8 · Agility for ordinary swimming, Strength to survive a storm', () => {
  const { a, danger } = setup()
  a.skills.agility.rating = 70
  a.skills.strength.rating = 25
  expect(danger('swim', 42).summary).toContain('Succeeded')
  expect(danger('drowning', 42).patch.damage).toBe(1)
  expect(() => danger('swim', 42, { skill: 'strength' })).toThrow('hazard')
})
test('B9 · Magnitude gives one Edge for Strength against damage, not for exertion', () => {
  const { a, party, m, danger } = setup()
  const hazard = (id: string, skill = hazards[id].skill) =>
    planAttempt(newBook(), party, { ...m, hazard: id, skill }).net
  expect(hazard('fall20')).toBe(0)
  a.magnitude = 2
  for (const id of ['fall20', 'drowning', 'crush', 'freezing', 'poison', 'exotic', 'deprivation'])
    expect(hazard(id), id).toBe(1)
  for (const id of ['lift', 'march', 'breath', 'fire']) expect(hazard(id), id).toBe(0)
  expect(hazard('freezing', 'lore')).toBe(0)
  expect(() => danger('fall20', 42, { context: ['Magnitude'] })).toThrow('circumstances')
  const strength = actions(a).checks.find((t) => t.id === 'strength')!
  expect(sheetPlan(a, strength).net).toBe(0)
  expect(sheetPlan(a, strength, { context: ['Magnitude'] }).net).toBe(1)
  Object.assign(a, { damage: 2, restReady: true })
  expect(fieldPlan(party, 'a', { ...initialField, kind: 'rest' }).net).toBe(1)
})
test('hazard consequences use worn protection only by agreement, then worsen real injuries', () => {
  const { a, danger } = setup()
  a.worn = true
  a.armourId = 'medium-armour'
  expect(danger('fall10', 86).patch.damage).toBe(2)
  expect(danger('fall10', 86, { armour: true }).patch.damage).toBe(1)
  a.damage = 2
  const fall = danger('fall10', 23)
  expect(fall.patch.damage).toBe(3)
  expect(fall.patch.injuries).toHaveLength(1)
  expect(fall.patch.infection).toBe(true)
  expect(fall.book.objective).toBeNull()
})
test('exposure, sickness, food, shelter and mob rulings show all four grades', () => {
  const { a, danger } = setup()
  for (const kind of [
    'march',
    'patrol',
    'freezing',
    'poison',
    'deprivation',
    'exotic',
    'forage',
    'shelter',
    'mob',
  ]) {
    const outcomes = grades.map((v) => danger(kind, v).summary.split(' · ').slice(4).join(' · '))
    const expected: Record<string, string[]> = {
      march: ['Sick', 'Exhausted', 'Unaffected', 'Unaffected'],
      poison: ['Sick · Wounded', 'Sick', 'Exhausted', 'Unaffected'],
      exotic: ['Sick · Maimed', 'Sick · Wounded', 'Sick', 'Exhausted'],
      forage: [
        'Nothing found · Sick',
        'Nothing found',
        'Feed four for two days',
        'Feed four for five days',
      ],
      shelter: ['Greater exposure', 'Greater exposure', 'Less exposure', 'Less exposure'],
      mob: ['Attacked', 'Attacked', 'Avoid a fight', 'Avoid a fight'],
    }
    expect(outcomes).toEqual(expected[kind === 'patrol' ? 'march' : kind] ?? expected.poison)
  }
  a.conditions.Drunk = true
  expect(danger('march', 86).patch['conditions.Sick']).toBe(true)
  expect(danger('march', 86).patch['skills.strength.advancement']).toBeUndefined()
})
test('movement restrictions follow armour, load and active injuries', () => {
  const { a, danger } = setup()
  a.armourId = 'heavy-armour'
  a.worn = true
  expect(danger('march', 23).lines.join()).toContain('Stifling')
  expect(() => danger('swim', 11)).toThrow(/Stow/)
  a.worn = false
  a.conditions.Overencumbered = true
  expect(movementLimit(a, 'swim')).toContain('overencumbered')
  a.conditions.Overencumbered = false
  a.damage = 3
  a.injuries = ['Chest']
  expect(() => danger('swim', 11)).toThrow(/Chest/)
  expect(() => danger('breath', 11)).toThrow(/Chest/)
  expect(() => danger('jump', 11)).toThrow(/Chest/)
  a.injuries = ['Gut']
  expect(() => danger('lift', 11)).toThrow(/Gut/)
  a.injuries = ['Left leg']
  expect(() => danger('climb', 11)).toThrow(/leg/)
  a.damage = 1
  expect(movementLimit(a, 'climb')).toBe('')
})
test('old individual reviews still work, squad awards limit choices and clear on acceptance', () => {
  const { a } = setup()
  expect(() => marked(a, ['', 'lore', ''])).toThrow(/unanimous/)
  a.sessionAwards = [true, false, true]
  expect(() => marked(a, ['', 'lore', ''])).toThrow(/unanimous/)
  expect(() => marked(a, ['lore', '', 'lore'])).toThrow()
  expect(marked(a, ['lore', '', ''])).toEqual(['lore'])
  a.skills.lore.advancement = true
  a.review = [{ skill: 'lore', rating: 60, roll: 20, gain: 0, dice: [] }]
  expect(accept(a)).toMatchObject({ sessionAwards: [], sessions: 1, review: [] })
})
test('automatic hazard traits cannot be counted twice, and situational flaws remain optional', () => {
  const { a, danger } = setup()
  Object.assign(a, addFlaw(a, 'Ailing'))
  expect(danger('march', 21).lines.join()).toContain('Snag · Ailing')
  expect(() => danger('march', 21, { context: ['Ailing'] })).toThrow(/circumstances/)
  expect(danger('deprivation', 21, { context: ['Ailing'] }).lines.join()).toContain('Snag · Ailing')
  Object.assign(a, addFlaw(a, 'Can’t Swim'))
  expect(danger('swim', 21).lines.join()).toContain('Can’t Swim')
  expect(() => danger('swim', 21, { context: ['Landwise'] })).toThrow()
})
test('B1 · Hold blocks deliberate actions and participation, preserving forced tests', () => {
  const { a, party, m, book, danger } = setup()
  a.effects = [
    {
      id: 'hold',
      name: 'Hold',
      caster: 'b',
      source: 'b',
      details: '',
      duration: '',
      seconds: 60,
      power: 5,
      item: '',
      amount: 1,
      note: '',
      muted: false,
      boosted: false,
    },
  ]
  expect(danger('poison', 81).patch['conditions.Sick']).toBe(true)
  expect(() => danger('march', 21)).toThrow(/Held/)
  expect(() => danger('swim', 21)).toThrow(/movement/)
  expect(() => danger('patrol', 21)).toThrow(/Held/)
  expect(() => danger('forage', 21)).toThrow(/Held/)
  expect(() => planAttempt(book, party, { ...m, skill: 'command' })).toThrow(/Held/)
  expect(() =>
    planAttempt(book, party, { ...m, pc: 'b', participants: ['b', 'a'], skill: 'lore' }),
  ).toThrow(/Held/)
  for (const t of actions(a).checks) {
    if (t.skill === 'luck') expect(testBlock(a, t, 'normal')).toBeUndefined()
    else expect(testBlock(a, t, 'normal')).toMatch(/Held/)
  }
  expect(danger('fall10', 81).patch.damage).toBe(2)
  expect(
    fieldResult(party, 'a', { ...initialField, kind: 'trauma', trauma: 'Terror' }, [21]).roll.ok,
  ).toBe(true)
  a.effects = []
  expect(danger('patrol', 21).summary).toContain('Success')
})
test('B2 · Head injury blocks Shooting for the roller and helpers until healed', () => {
  const { a, party, m, book } = setup()
  a.damage = 3
  a.injuries = ['Head']
  const shooting = actions(a).checks.find((t) => t.skill === 'shooting')!
  const shot = { ...m, skill: 'shooting' as const }
  expect(() => resolveTest(a, shooting, 'normal', [21])).toThrow(/Head/)
  expect(() => planAttempt(book, party, shot)).toThrow(/Head/)
  expect(() =>
    fieldPlan(party, 'b', {
      ...initialField,
      skill: 'lore',
      second: 'shooting',
      participants: ['b', 'a'],
    }),
  ).toThrow(/Head/)
  expect(
    fieldPlan(party, 'a', {
      ...initialField,
      skill: 'alertness',
      participants: ['a'],
    }).notes.join(),
  ).toContain('standing watch')
  a.damage = 2
  expect(resolveTest(a, shooting, 'normal', [21]).ok).toBe(true)
  expect(attempt(book, party, shot, [21]).book.objective?.progress).toBe(1)
})
function battle() {
  const { a } = setup()
  const r: Roster = {
    names: { a: 'Stitch', x: 'Guard' },
    pc: { a },
    npc: { x: { profile: 'guard', damage: 0, retreated: false, notes: '' } },
  }
  const f = start(r)
  f.ranks = ranks({ allies: 21, foes: 30 })
  return { f, r }
}
test('wider ranks ignore empty rounds, favour the Company on ties and count only full tens still able', () => {
  const { f } = battle()
  expect(otherLosses(f).n).toBe(0)
  f.attacks = { hit: 1, miss: 1 }
  expect(settleRanks(f)).toContain('3 enemy')
  expect(settleRanks(f)).toBe('')
  f.round++
  expect(otherLosses(f).n).toBe(2)
  f.attacks.miss++
  expect(settleRanks(f)).toContain('2 allied')
  expect(f.ranks?.wounded).toEqual({ allies: 2, foes: 3 })
  expect(() => ranks({ allies: -1, foes: 4 })).toThrow()
})
test('rolled attacks and manual rulings feed a single round tally and reset at the next round', () => {
  const { f, r } = battle()
  const shot = { ...move, pc: 'a', foe: 'x', action: 'weapon-sword', distance: 2, edge: false }
  expect(resolve(f, r, shot, [23]).fight.attacks).toEqual({ hit: 1, miss: 0 })
  const order = { actor: 'a', target: 'x', action: 'miss' as const, severity: 2, piercing: false }
  const miss = referee(f, r, order)
  expect(miss.fight.attacks).toEqual({ hit: 0, miss: 1 })
  const end = referee(miss.fight, r, { ...order, actor: 'x', target: 'a', action: 'hold' })
  const next = advance(end.fight, r)
  expect(next.fight.attacks).toEqual({ hit: 0, miss: 0 })
  expect(next.fight.ranks?.wounded).toEqual({ allies: 2, foes: 0 })
  expect(f.ranks?.wounded.allies).toBe(0)
})
test('Wounded ordinary opponents may flee instead of falling', () => {
  const { f, r } = battle()
  const changes = { x: { damage: 2 } }
  const lines: string[] = []
  r.npc.x.withdrawWounded = true
  resolveFalls(f, r, changes, lines)
  expect(changes.x).toMatchObject({ retreated: true, damage: 2 })
  expect(lines.join()).toContain('retreats wounded')
})

test('G2 · the approach is shared across skill tests and separate from personal Luck', () => {
  const { a, b, m, book, party } = setup()
  const won = attempt(approach(book, 'stealth', 'best'), party, m, [24])
  b.approach = { carry: won.book.carry, revision: won.book.revision }
  const lore = actions(b).checks.find((t) => t.skill === 'lore')!
  const luck = actions(b).checks.find((t) => t.skill === 'luck')!
  expect(sheetPlan(b, lore).net).toBe(1)
  expect(sheetPlan(b, luck).net).toBe(0)
  b.battleEdge = true
  expect(sheetPlan(b, lore).net).toBe(2)
  expect(sheetPlan(b, luck).net).toBe(1)
  a.damage = 2
  expect(fieldPlan(party, 'b', { ...initialField, kind: 'aid', target: 'a' }).net).toBe(2)
  b.approach.carry = -1
  expect(sheetPlan(b, lore).net).toBe(0)
  expect(fieldPlan(party, 'b', { ...initialField, kind: 'aid', target: 'a' }).net).toBe(0)
})

test('T2 · only an ordinary critical field success offers one GM benefit', () => {
  const { book, m, party, danger } = setup()
  const outcome = (kind: 'double' | 'quick' | 'story') =>
    attempt(book, party, m, [1], undefined, { kind, detail: 'Enemy numbers' })
  const preview = attempt(book, party, m, [1])
  expect(preview.pending).toBe(true)
  expect(book.objective?.progress).toBe(0)
  expect(outcome('double').book.objective?.progress).toBe(2)
  expect(outcome('quick').book.objective?.progress).toBe(1)
  expect(outcome('quick').book.history.at(-1)).toContain('Half the time')
  expect(outcome('story').book.objective?.progress).toBe(1)
  expect(outcome('story').book.history.at(-1)).toContain('Enemy numbers')
  expect(outcome('story').pending).toBe(false)
  expect(
    attempt(progress(book, 1), party, m, [11], undefined, { kind: 'double' }).book.objective
      ?.progress,
  ).toBe(2)
  expect(attempt(book, party, m, [24]).pending).toBe(false)
  expect(() => attempt(book, party, m, [24], undefined, { kind: 'double' })).toThrow('critical')
  expect(danger('forage', 1).pending).toBe(false)
  expect(danger('fall10', 1).pending).toBe(false)
})
