import { expect, test } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { shared } from '../src/files'
import { example } from './fixtures'
import { spells } from '../src/rules/spells'
import { newSoldier, actions, incoming, sheetPlan, snags } from '../foundry/play'
import { anchorWork, pendingAnchors, elapsedWorkDays } from '../foundry/anchors'
import { AnchorRound, Permanence } from '../foundry/anchor-panel'
import { transaction } from '../foundry/stores'
import { arcanaDefaults, keen, tick } from '../foundry/arcana'
import {
  start,
  unit,
  turn,
  resolve,
  advance,
  move,
  preview,
  referee,
  options,
  type Roster,
  type Result,
} from '../foundry/skirmish'
import { basic, plan, resolveMagic, type Choices } from '../foundry/sorcery'
import {
  war,
  battle,
  battleOdds,
  pressure,
  casualties,
  siege,
  impact,
  impactPlan,
  capturePlan,
  type SiegeOrder,
  type Draw,
} from '../foundry/war'
import { settle, weave, learning, npcPlan, assisted, type Cast, type Field } from '../foundry/weave'
import { Arcana, NPCMagic, Targeting } from '../foundry/magic-panel'
import { WarPanel } from '../foundry/war-panel'
import {
  nextDay,
  advancement,
  recoverLost,
  consequence,
  firstAid,
  fieldPlan,
  fieldResult,
  initialField,
  marked,
} from '../foundry/campaign'
import {
  count,
  equipStock,
  featsOf,
  gifted,
  milestone,
  relieveStress,
  spellsOf,
} from '../foundry/service'
import { newBook, initialAttempt, planAttempt, attempt } from '../foundry/field'
const dice =
  (...rolls: number[][]): Draw =>
  async (n, faces = 100) => {
    const row = rolls.shift()
    if (!row || row.length !== n || row.some((x) => x < 1 || x > faces))
      throw Error('Expected ' + n + 'd' + faces + ' got ' + row)
    return row
  }
function field(combat = true): Field {
  const caster = newSoldier(shared(example(true))),
    friend = newSoldier(shared(example()))
  caster.enlistment.spells = structuredClone(spells)
  const r: Roster = {
    names: { a: 'Caster', b: 'Friend', x: 'Enemy' },
    pc: { a: caster, b: friend },
    npc: { x: { profile: 'regular', damage: 0, retreated: false, notes: '', ...arcanaDefaults() } },
  }
  const f = start(r)
  f.objective = { rule: 'attacks', result: '', name: 'Secure the gate', detail: '' }
  const distances: Record<string, number> = {}
  for (const [k, x] of Object.entries({ a: 0, b: 3, x: 4 }))
    for (const [l, y] of Object.entries({ a: 0, b: 3, x: 4 }))
      distances[k + ':' + l] = Math.abs(x - y)
  return { f, r, combat, distances }
}
const cast = (id: string, c: Partial<Choices> = {}, action: Cast['action'] = 'cast'): Cast => ({
  action,
  id,
  choices: { ...basic, ...c },
})
const apply = (v: Field, result: Result) => {
  v.f = result.fight
  for (const [id, patch] of Object.entries(result.changes)) {
    for (const [path, value] of Object.entries(patch)) {
      const keys = path.split('.'),
        leaf = keys.pop()!
      const obj = keys.reduce((x, k) => x[k], (v.r.pc[id] ?? v.r.npc[id]) as any)
      obj[leaf] = value
    }
  }
}
const front = { kind: 'assault', id: 'a', dodge: true, risk: false, profile: 'regular' } as const
test('severe pressure, real defences, win a round, one Edge per soldier and spend it on a test', async () => {
  const v = field(),
    r = v.r
  v.f.war = { ...war(), outnumbered: true, training: 1 }
  for (const u of v.f.units) u.spent = true
  expect(() => advance(v.f, r)).toThrow('Company')
  await expect(battle(v.f, r, { kind: 'roll' }, dice())).rejects.toThrow('attacks')
  for (const id of ['a', 'b'])
    for (const left of [1, 0]) {
      const res = await battle(v.f, r, { ...front, id }, dice([25]))
      apply(v, res)
      expect(pressure(v.f, r, id)).toBe(left)
      expect(v.f.units.length).toBe(3)
    }
  apply(v, await battle(v.f, r, { kind: 'roll' }, dice([80, 21])))
  expect(r.pc.a.battleEdge).toBe(true)
  expect(v.f.war?.wins).toBe(1)
  await expect(battle(v.f, r, { kind: 'roll' }, dice())).rejects.toThrow('already')
  apply(v, advance(v.f, r))
  const m = { ...move, pc: 'a', foe: 'x', action: 'task', skill: 'lore' }
  expect(preview(v.f, r, m).mode).toBe('edge')
  apply(v, resolve(v.f, r, m, [13, 80]))
  expect(r.pc.a.battleEdge).toBe(false)
  expect(r.pc.b.battleEdge).toBe(true)
  expect(pressure(v.f, r, 'a')).toBe(2)
})
test('tracked attacks, enemy reply, retreat and capture lead to divergent results and exact casualties', async () => {
  const v = field(),
    r = v.r
  v.f.war = war()
  apply(
    v,
    referee(v.f, r, { actor: 'b', target: 'x', action: 'miss', piercing: false, severity: 1 }),
  )
  apply(
    v,
    referee(v.f, r, { actor: 'a', target: 'x', action: 'hit', piercing: false, severity: 1 }),
  )
  expect(battleOdds(v.f, r)).toMatchObject({ net: 1, hit: 1, miss: 1 })
  r.pc.b.damage = 4
  v.f.hits = v.f.goal
  apply(v, await battle(v.f, r, { kind: 'roll' }, dice([91, 33], [88, 94])))
  expect(v.f.war?.captures).toEqual([{ id: 'b', escaped: false }])
  apply(v, await battle(v.f, r, { kind: 'final' }, dice([89, 65], [4])))
  expect(turn(v.f, r).result).toBe('Victory')
  expect(v.f.war?.final).toMatchObject({ won: false, rate: 17, reason: 'Enemy reinforcements' })
  expect(casualties(3).rate).toBe(3)
  expect(casualties(100).rate).toBe(20)
  expect(casualties(90).rate).toBe(19)
  apply(v, await battle(v.f, r, { kind: 'casualty', id: 'x', tough: true }, dice([7])))
  expect(r.npc.x.damage).toBe(1)
  await expect(battle(v.f, r, { kind: 'casualty', id: 'x', tough: true }, dice())).rejects.toThrow()
})
test('a prepared contribution uses the action and a single stress, replacing Luck with Power', async () => {
  const v = field(),
    r = v.r
  v.f.war = war()
  r.pc.a.prepared = [{ id: 'sense', details: '', focused: true }]
  apply(
    v,
    await battle(
      v.f,
      r,
      { kind: 'back', id: 'a', spell: 'sense', description: 'Locate the ambush' },
      dice(),
    ),
  )
  expect(unit(v.f, 'a').spent).toBe(true)
  expect(r.pc.a).toMatchObject({ stress: 1, prepared: [] })
  v.f.hits = v.f.goal
  apply(v, await battle(v.f, r, { kind: 'roll' }, dice([56])))
  expect(v.f.war?.wins).toBe(1)
})
test('barriers, weakened structures, enemy crews and indestructible metal', async () => {
  const v = field()
  const m: SiegeOrder = {
    kind: 'build',
    id: 'a',
    name: 'Gate',
    barrier: 0,
    material: 1,
    tool: 2,
    affected: 'a',
    supplied: true,
    fullDay: true,
    crew: 'enemy',
    size: 0,
    risk: false,
    engine: 1,
  }
  const go = async (kind: SiegeOrder['kind'], ...rolls: number[][]) =>
    apply(v, await siege(v.f, v.r, { ...m, kind, day: (v.f.site?.day ?? 0) + 1 }, dice(...rolls)))
  await go('build')
  await go('break')
  expect(v.f.site?.breached).toBe(true)
  await go('fire', [11])
  expect(v.f.site?.broken).toBe(true)
  await expect(go('fire')).rejects.toThrow()
  await go('repair')
  await go('fire', [85])
  expect(v.f.site?.weak).toBe(true)
  await go('fire', [82])
  expect(v.f.site).toMatchObject({ destroyed: true, day: 3 })
  expect(impact(3, true, 4)).toMatchObject({ destroyed: false, power: 4 })
  await go('avoid', [95])
  expect(v.r.pc.a.damage).toBe(5)
})
test('mass and duration scales, omitted components, exposure and precise spending across the catalogue', () => {
  const s = field().r.pc.a
  for (const [id, key, n, value] of [
    ['animation', 'mass', 3, '2 lb'],
    ['earth-talent', 'mass', 6, '3 tons'],
    ['shaping', 'mass', 3, '50 lb'],
    ['vitality', 'duration', 3, '1 week'],
    ['healing', 'area', 2, '2 yd'],
    ['necromancy', 'future', 3, '6 months'],
    ['water-talent', 'volume', 3, '30 gallons'],
  ] as const) {
    const p = plan(s, id, { ...basic, time: n + Number(id === 'healing'), spend: { [key]: n } })
    expect(p.effects[key]).toBe(value)
    expect(p.errors).toEqual([])
  }
  for (const sp of spells) expect(plan(s, sp.id).errors).toEqual([])
  expect(plan(s, 'keenness', { ...basic, time: 2, spend: { keen: 1 } }).used).toBe(2)
  expect(
    plan(s, 'light-talent', { ...basic, time: 3, spend: { flash: 2, duration: 1 } }).errors.join(),
  ).toContain('instant')
})
test('allies inside a Blast share its effects. Interrupted and unarmed victims keep no false focus', async () => {
  const v = field()
  const q = cast('blast-fire', {
    target: 'x',
    ingredient: true,
    exertion: true,
    spend: { area: 1 },
  })
  const result = await weave(v, 'a', q, dice([35]))
  apply(v, result)
  expect(v.r.pc.b.damage).toBe(1)
  expect(v.r.npc.x.damage).toBe(1)
  expect(v.r.pc.a.damage).toBe(0)
  expect(v.r.pc.a.spent).toEqual(['blast-fire'])
  expect(unit(v.f, 'a').spent).toBe(true)
  await expect(weave(v, 'a', cast('sense'), dice())).rejects.toThrow('turn')
})
test('prepared choice is retained, released once and obeys visibility and range', async () => {
  const v = field(false)
  apply(
    v,
    await weave(
      v,
      'a',
      cast('blast-fire', { ingredient: true, spend: { damage: 1 } }, 'prepare'),
      dice([20]),
    ),
  )
  expect(v.r.pc.a.stress).toBe(1)
  v.combat = true
  const m = cast('blast-fire', { target: 'x' }, 'release')
  v.distances['a:x'] = 20
  await expect(weave(v, 'a', m, dice())).rejects.toThrow('range')
  v.distances['a:x'] = 4
  apply(v, await weave(v, 'a', m, dice()))
  expect(v.r.npc.x.damage).toBe(2)
  expect(v.r.pc.a).toMatchObject({ stress: 0, prepared: [], spent: ['blast-fire'] })
})
test('Hold, Affliction and friendly fire end without erasing an existing condition', async () => {
  const v = field(),
    r = v.r
  apply(v, await weave(v, 'a', cast('hold', { target: 'b' }), dice()))
  expect(options(v.f, r, 'b', 'x').map((x) => x.key)).toEqual(['held'])
  const hit = incoming(r.pc.a, 2, true)
  const changes = settle(r, { a: { ...hit.changes, focus: { id: '', details: '' } } })
  expect(changes.b.effects).toEqual([])
  v.combat = false
  apply(v, await weave(v, 'a', cast('affliction', { target: 'b' }), dice()))
  expect(snags(r.pc.b, 'craft')).toContain('Affliction')
  r.pc.b.conditions.Sick = true
  apply(v, await weave(v, 'a', cast('sense'), dice()))
  expect(r.pc.b.effects).toEqual([])
  expect(r.pc.b.conditions.Sick).toBe(true)
})
test('Protection stops piercing and erodes on penetration. Keenness changes actual damage and crumbles one weapon', async () => {
  const v = field(false),
    s = v.r.pc.a
  apply(
    v,
    await weave(
      v,
      'a',
      cast('protection', { ingredient: true, spend: { protect: 1 } }),
      dice([17]),
    ),
  )
  expect(incoming(s, 2, true).after).toBe(0)
  expect(incoming(s, 4, true).changes.effects?.[0].amount).toBe(1)
  expect(tick(s, 5).effects).toEqual([])
  apply(v, await weave(v, 'a', cast('keenness', { target: 'b', item: 'sword' }), dice()))
  const friend = v.r.pc.b
  expect(count(friend, 'sword')).toBe(1)
  expect(
    preview(v.f, v.r, { ...move, pc: 'b', foe: 'x', action: 'weapon-sword' }).inflict(false),
  ).toBeGreaterThan(3)
  apply(v, await weave(v, 'b', { ...cast('', {}, 'expire'), amount: 5 }, dice()))
  expect(count(friend, 'sword')).toBe(0)
})
test('Resistance, linked taglocks and Dispel reconcile ritual stress on the right actor', async () => {
  const v = field(false),
    s = v.r.pc.a
  v.r.pc.b = structuredClone(s)
  apply(v, await weave(v, 'b', cast('resistance'), dice()))
  apply(v, await weave(v, 'a', cast('blast-fire', { target: 'b' }), dice()))
  expect(v.r.pc.b.damage).toBe(0)
  apply(v, await weave(v, 'a', cast('dispel', { target: 'b', counterId: 'resistance' }), dice()))
  expect(v.r.pc.b).toMatchObject({ effects: [], stress: 0, focus: { id: '' } })
  apply(v, await weave(v, 'b', cast('resistance', { time: 2, spend: { counter: 2 } }), dice([25])))
  apply(
    v,
    await weave(
      v,
      'a',
      cast('blast-fire', { target: 'b', taglock: true, tag: 'b', spend: { damage: 2 } }),
      dice([34]),
    ),
  )
  expect(v.r.pc.b.damage).toBe(3)
})
test('Healing shortens rest and Vitality gives the Dying test an Edge', async () => {
  const v = field(false),
    s = v.r.pc.b
  s.damage = 2
  apply(v, await weave(v, 'a', cast('healing', { target: 'b' }), dice()))
  expect(nextDay(s)).toMatchObject({ restReady: true, effects: [] })
  apply(v, await weave(v, 'a', cast('vitality'), dice()))
  v.r.pc.a.damage = 4
  expect(sheetPlan(v.r.pc.a, actions(v.r.pc.a).specials[0]).plus).toContain('Vitality')
})
test('the caster can add an Edge to offset a guilt Snag without changing the next test', async () => {
  const v = field(false)
  const order = { ...cast('', { adjust: 1 }, 'guilt'), amount: 1 }
  const result = await weave(v, 'a', order, dice([15]), undefined, false)
  expect(result.lines).toContain('Added 1 Edge · Even')
  expect(result.lines).toContain('Snag · guilt')
  await weave(v, 'a', { ...order, choices: basic }, dice([15, 28]))
})
test('study gates matching energies, applies time, learning costs, resilience and Power advancement', async () => {
  const v = field(false),
    s = v.r.pc.a
  s.enlistment.spells = []
  expect(() => learning(s, 'dampening-cold', 'Tutor')).toThrow('Blast')
  s.magnitude = 2
  expect(learning(s, 'blast-cold', 'Experiment').duration).toBe('3 months')
  apply(v, await weave(v, 'a', { ...cast('blast-cold', {}, 'study'), value: 'Tutor' }, dice([18])))
  expect(s).toMatchObject({ learned: ['blast-cold'], resilience: 1, stress: 0 })
  expect(learning(s, 'dampening-cold', 'Tutor').duration).toBe('7 days')
  expect(advancement(s, 'power', 17, []).gain).toBe(2)
})
test('named help is verified, rolls only once and charges each helper on failure', async () => {
  const v = field(false),
    s = v.r.pc.a
  expect(() => assisted(v.r, 'a', { ...basic, assistants: ['b'] })).toThrow('sorcerers')
  v.r.pc.b = structuredClone(s)
  const result = await weave(
    v,
    'a',
    cast('blast-fire', { target: 'x', assistants: ['b'], spend: { damage: 1 } }),
    dice([87]),
  )
  expect(result.changes.b.stress).toBe(1)
  expect(result.changes.x).toBeUndefined()
  expect(result.outcome).toContain('Awry')
})
test('NPC ready spells and strenuous allowances, daily stress forfeiture, combat restrictions', async () => {
  const v = field(),
    n = v.r.npc.x
  n.slots = ['blast-fire', 'hold', 'resistance', 'vitality']
  const c = { ...basic, target: 'a', spend: { damage: 3 } }
  expect(npcPlan(n, 0, c)).toMatchObject({ points: 3, ready: true })
  for (const k of ['a', 'b']) unit(v.f, k).spent = true
  await expect(
    weave(v, 'x', { ...cast('resistance', { spend: { counter: 6 } }), index: 2 }, dice()),
  ).rejects.toThrow('10 minutes')
  apply(v, await weave(v, 'x', { ...cast('blast-fire', c), index: 0 }, dice()))
  expect(v.r.pc.a.damage).toBe(4)
  expect(n.usedSlots).toEqual([0])
  v.combat = false
  await expect(weave(v, 'x', { ...cast('blast-fire', c), index: 0 }, dice())).rejects.toThrow(
    'unused',
  )
  apply(
    v,
    await weave(
      v,
      'x',
      { ...cast('resistance', { spend: { counter: 6 }, sacrificeSlot: 1 }), index: 2 },
      dice(),
    ),
  )
  expect(n.usedSlots).toEqual([0, 2, 1])
  apply(v, await weave(v, 'x', cast('', {}, 'refill'), dice()))
  expect(n.usedSlots).toEqual([])
})
test('anchoring delays the effect, floors stress and can trigger after the caster dies', async () => {
  const v = field(false),
    s = v.r.pc.a
  apply(
    v,
    await weave(
      v,
      'a',
      cast('blast-fire', {
        target: 'x',
        ingredient: true,
        trigger: 'Door opens',
        spend: { anchor: 1 },
      }),
      dice([42]),
    ),
  )
  expect(s.anchors).toHaveLength(1)
  expect(v.r.npc.x.damage).toBe(0)
  s.damage = 5
  apply(v, await weave(v, 'a', cast('blast-fire', { target: 'x' }, 'trigger'), dice()))
  expect(s.anchors).toHaveLength(0)
  expect(s.stress).toBe(0)
  expect(v.r.npc.x.damage).toBe(1)
})
test('secret answers, dark acts and psychic projection are separate from spell control', async () => {
  const v = field(false),
    s = v.r.pc.a
  apply(v, await weave(v, 'a', cast('necromancy'), dice()))
  await expect(
    weave(v, 'a', cast('', {}, 'prophecy'), dice([90]), undefined, false),
  ).rejects.toThrow('GM')
  expect((await weave(v, 'a', cast('', {}, 'prophecy'), dice([90]))).outcome).toBe('False')
  apply(v, await weave(v, 'a', cast('', {}, 'guilt'), dice([99])))
  expect(s.stress).toBe(3)
  expect(s.serviceFlaws.some((x) => x.name === 'Tainted')).toBe(true)
})
test('spell and battle controls render with a fresh roster and no optional flags', () => {
  const v = field(),
    props = {
      v: { ...v, gm: true, self: 'a', run: async () => {} },
      disabled: false,
      send: () => {},
    }
  expect(renderToStaticMarkup(createElement(Arcana, props))).toContain('Power, guilt')
  expect(
    renderToStaticMarkup(
      createElement(NPCMagic, { ...props, v: { ...props.v, self: 'x' }, error: () => {} }),
    ),
  ).toContain('NPC sorcery')
  expect(
    renderToStaticMarkup(
      createElement(WarPanel, { ...v, gm: true, busy: false, submit: () => {} }),
    ),
  ).toContain('Major battle')
})

test('a rout with no rounds won gives final Luck a Snag and rolls a reason for defeat', async () => {
  const v = field(),
    r = v.r
  v.f.war = war()
  apply(
    v,
    referee(v.f, r, { actor: 'b', target: '', action: 'retreat', severity: 0, piercing: false }),
  )
  apply(
    v,
    referee(v.f, r, { actor: 'a', target: '', action: 'retreat', severity: 0, piercing: false }),
  )
  expect(turn(v.f, r).result).toBe('Defeat')
  apply(v, await battle(v.f, r, { kind: 'roll' }, dice([62])))
  apply(v, await battle(v.f, r, { kind: 'final' }, dice([19, 80], [10])))
  expect(v.f.war?.final).toMatchObject({ won: false, rate: 18 })
})
test('B3 · Battle support checks both ends of a restraint before spending a preparation', async () => {
  const v = field(false)
  apply(v, await weave(v, 'a', cast('blast-fire', {}, 'prepare'), dice([21])))
  const { f, r } = v
  f.war = war()
  const support = () =>
    battle(
      f,
      r,
      { kind: 'back', id: 'a', spell: 'blast-fire', description: 'Break the line' },
      dice(),
    )
  const panel = () =>
    renderToStaticMarkup(createElement(WarPanel, { f, r, gm: true, busy: false, submit: () => {} }))
  const commit = 'How does the prepared spell help?'
  expect(panel()).toContain(commit)
  for (const [prisoner, holder] of [
    ['a', 'x'],
    ['x', 'a'],
  ]) {
    unit(f, prisoner).heldBy = holder
    const before = structuredClone(v)
    expect(panel()).not.toContain(commit)
    await expect(support()).rejects.toThrow(/ready sorcerer/)
    expect(v).toEqual(before)
    delete unit(f, prisoner).heldBy
  }
  expect(panel()).toContain(commit)
  const backed = await support()
  expect(backed.fight.war?.caster).toBe('a')
  expect(unit(backed.fight, 'a').spent).toBe(true)
  expect(backed.changes.a).toMatchObject({ prepared: [], stress: r.pc.a.stress + 1 })
})
test('B3 · A captive enemy cannot spend a battle spell slot', async () => {
  const { f, r } = field()
  f.war = war()
  unit(f, 'a').spent = unit(f, 'b').spent = true
  Object.assign(r.npc.x, { magnitude: 1, slots: ['sense'] })
  unit(f, 'x').heldBy = 'a'
  await expect(battle(f, r, { kind: 'opposition', id: 'x', slot: 0 }, dice())).rejects.toThrow(
    /enemy sorcerer/,
  )
  expect(unit(f, 'x').spent).toBe(false)
  expect(r.npc.x.usedSlots ?? []).toEqual([])
})
test('B4 · Losing the final casting feat disables quick, direct, prepared and battle spells', async () => {
  const v = field(false)
  const { f, r } = v,
    s = r.pc.a
  const quick = { ...move, pc: 'a', foe: 'x', distance: 4, action: 'stun', blastId: 'blast-fire' }
  const trade = (value: string) => {
    const replace = featsOf(s).findIndex((feat) => feat.name === 'Sorcerer')
    expect(replace).toBeGreaterThanOrEqual(0)
    Object.assign(s, milestone(s, { kind: 'Feat', value, replace, detail: '' }))
  }
  trade('Lucky')
  expect(gifted(s)).toBe(true)
  expect(resolve(f, r, quick, []).changes.x.damage).toBe(1)
  s.prepared = [{ id: 'sense', details: '', focused: true }]
  trade('Resilient')
  expect(gifted(s)).toBe(false)
  expect(spellsOf(s).some((sp) => sp.id === 'blast-fire')).toBe(true)
  expect(options(f, r, 'a', 'x').map((o) => o.key)).not.toContain('stun')
  expect(() => resolve(f, r, quick, [])).toThrow(/action/)
  expect(plan(s, 'blast-fire').errors.join()).toContain('Sorcerer')
  for (const action of ['cast', 'prepare', 'release'] as const)
    expect(() => resolveMagic(s, { action, id: 'sense', choices: basic })).toThrow(/Sorcerer/)
  await expect(weave(v, 'a', cast('blast-fire', { target: 'x' }), dice())).rejects.toThrow(
    /sorcerer/,
  )
  f.war = war()
  await expect(
    battle(f, r, { kind: 'back', id: 'a', spell: 'sense', description: 'Watch the flank' }, dice()),
  ).rejects.toThrow(/sorcerer/)
  expect(s.prepared).toHaveLength(1)
  Object.assign(s, milestone(s, { kind: 'Feat', value: 'Initiate', replace: -1, detail: '' }))
  expect(gifted(s)).toBe(true)
  expect(resolve(f, r, quick, []).changes.x.damage).toBe(1)
})
test('Magnitude contributions count toward the objective. Opposing spell slots subtract once', async () => {
  const v = field(),
    r = v.r
  v.f.war = war()
  r.pc.a.magnitude = 2
  r.pc.a.prepared = [{ id: 'sense', details: '', focused: true }]
  apply(
    v,
    await battle(
      v.f,
      r,
      { kind: 'back', id: 'a', spell: 'sense', description: 'Watch flanks' },
      dice(),
    ),
  )
  expect(v.f.hits).toBe(2)
  unit(v.f, 'b').spent = true
  Object.assign(r.npc.x, { magnitude: 1, slots: ['sense'] })
  apply(v, await battle(v.f, r, { kind: 'opposition', id: 'x', slot: 0 }, dice()))
  expect(v.f.hits).toBe(1)
  expect(r.npc.x.usedSlots).toEqual([0])
})
test('fire, masks, flares and exhaustion resolve separately per participant', async () => {
  const v = field(),
    r = v.r
  apply(
    v,
    await weave(v, 'a', cast('fire-talent', { target: 'x', note: 'Ignite' }), dice([11], [24])),
  )
  expect(r.pc.b.damage).toBe(0)
  expect(r.npc.x.damage).toBe(2)
  v.combat = false
  apply(v, await weave(v, 'a', cast('affliction', { target: 'b', masks: ['b'] }), dice()))
  expect(r.pc.b.effects).toEqual([])
  r.pc.b.conditions.Exhausted = true
  apply(v, await weave(v, 'a', cast('enervation', { target: 'b' }), dice()))
  expect(r.pc.b.conditions.Sick).toBe(true)
  apply(
    v,
    await weave(
      v,
      'a',
      cast('light-talent', { target: 'b', ingredient: true, spend: { flash: 1 } }),
      dice([20]),
    ),
  )
  expect(r.pc.b.panic).toBe(true)
})
test('long-range Blast checks actual distance and errancy once, before applying damage', async () => {
  const v = field(false)
  const m = cast('blast-fire', { target: 'x', distance: 200, time: 4, spend: { range: 4 } })
  const result = await weave(v, 'a', m, dice([25], [77]))
  expect(result.outcome).toContain('20.0 yd toward allies')
  expect(result.changes.x).toBeUndefined()
  await expect(
    weave(v, 'a', cast('blast-fire', { target: 'x', distance: 11 }), dice()),
  ).rejects.toThrow('range')
})
test('re-aiming a field clears the previous victims and leaves the latest focus', async () => {
  const v = field(false)
  apply(v, await weave(v, 'a', cast('hold', { target: 'x' }), dice()))
  apply(v, await weave(v, 'a', cast('hold', { target: 'b' }), dice()))
  expect(v.r.npc.x.effects).toEqual([])
  expect(v.r.pc.b.effects[0].id).toBe('hold')
  apply(v, await weave(v, 'a', cast('', {}, 'stop'), dice()))
  expect(v.r.pc.b.effects).toEqual([])
})
test('dead fields, suppressed power, combat restrictions and severance are enforced', async () => {
  const v = field(false)
  v.r.pc.b = structuredClone(v.r.pc.a)
  apply(v, await weave(v, 'a', cast('', {}, 'veil'), dice()))
  await expect(weave(v, 'a', cast('sense'), dice())).rejects.toThrow('active')
  apply(v, await weave(v, 'a', cast('', {}, 'veil'), dice()))
  apply(v, await weave(v, 'a', cast('hold', { target: 'b' }), dice()))
  apply(v, await weave(v, 'a', { ...cast('', {}, 'field'), value: 'dead' }, dice()))
  expect(v.r.pc.b.effects).toEqual([])
  await expect(weave(v, 'a', cast('sense'), dice())).rejects.toThrow()
  apply(
    v,
    await weave(v, 'b', { ...cast('', {}, 'sever'), value: 'confirmed', target: 'a' }, dice()),
  )
  expect(v.r.pc.a.severed).toBe(true)
  v.combat = true
  await expect(weave(v, 'b', cast('charm'), dice())).rejects.toThrow('combat')
})
test('matching blends pay both costs while ordinary sleep and triggering do not recast them', async () => {
  const v = field(false)
  const c = { ingredient: true, spend: { blend: 1 } }
  apply(v, await weave(v, 'a', cast('sense', { ...c, blendWith: 'blast-fire' }), dice([32])))
  expect(v.r.pc.a.blends).toHaveLength(1)
  const res = await weave(
    v,
    'a',
    cast('blast-fire', { ...c, blendWith: 'sense', target: 'b' }),
    dice([30]),
  )
  expect(res.outcome).toContain('Blended')
  apply(v, res)
  expect(v.r.pc.a.blends).toEqual([])
  expect(v.r.pc.a.spent).toEqual(['sense', 'blast-fire'])
})
test('Thaumaturgy cannot change a concentration effect, and a fixed ward can be strengthened', async () => {
  const v = field(false)
  v.r.pc.b = structuredClone(v.r.pc.a)
  apply(v, await weave(v, 'b', cast('protection'), dice()))
  apply(
    v,
    await weave(
      v,
      'a',
      cast('thaumaturgy', { target: 'b', counterId: 'protection', revisions: { protect: 1 } }),
      dice(),
    ),
  )
  expect(v.r.pc.b.effects[0]).toMatchObject({ amount: 2, power: 1 })
  apply(v, await weave(v, 'b', { ...cast('protection', {}, 'focus'), index: 0 }, dice()))
  await expect(
    weave(v, 'a', cast('thaumaturgy', { target: 'b', counterId: 'protection' }), dice()),
  ).rejects.toThrow('fixed')
})
test('a permanent anchor costs ten Power split once, requires a GM and survives use', async () => {
  const v = field(false),
    s = v.r.pc.a
  v.r.pc.b = structuredClone(s)
  apply(
    v,
    await weave(
      v,
      'a',
      cast('blast-fire', { ingredient: true, trigger: 'Cross the gate', spend: { anchor: 1 } }),
      dice([22]),
    ),
  )
  const m = cast('blast-fire', { assistants: ['b'] }, 'permanent')
  await expect(weave(v, 'a', m, dice(), undefined, false)).rejects.toThrow('GM')
  apply(v, await weave(v, 'a', m, dice()))
  expect(s.skills.power.rating).toBe(55)
  expect(v.r.pc.b.skills.power.rating).toBe(55)
  expect(s.stress).toBe(0)
  apply(v, await weave(v, 'a', cast('blast-fire', { target: 'x' }, 'trigger'), dice()))
  expect(s.anchors[0].permanent).toBe(true)
  expect(nextDay(s).anchors?.length).toBe(1)
})

const quickBlast = {
  ...move,
  pc: 'a',
  foe: 'x',
  distance: 4,
  action: 'maim',
  blastId: 'blast-fire',
}
const aimedBlast = cast('blast-fire', {
  target: 'x',
  ingredient: true,
  exertion: true,
  spend: { damage: 2 },
})
function blastControls(v: Field, c: Choices) {
  return renderToStaticMarkup(
    createElement(Targeting, {
      v: { ...v, self: 'a', gm: true, run: async () => {} },
      p: plan(v.r.pc.a, 'blast-fire', c),
      c,
      change: () => {},
      disabled: false,
    }),
  )
}

test('A5, A9 · Blast presets agree with Spells on wards, immunity and dead fields', async () => {
  for (const [ward, expected] of [
    ['none', 3],
    ['partial', 2],
    ['full', 0],
    ['dead', 0],
    ['magnitude', 0],
    ['fire', 0],
  ] as const) {
    const v = field(false),
      n = v.r.npc.x
    if (ward === 'dead') n.field = 'dead'
    if (ward === 'magnitude') n.magnitude = 2
    if (['full', 'partial', 'fire'].includes(ward)) {
      const fire = ward === 'fire'
      const id = fire ? 'dampening-fire' : 'resistance'
      n.slots = [id, 'sense']
      const counter = ward === 'full' ? 2 : 1
      const c = cast(id, {
        spend: fire ? { other: 3 } : { counter, other: 3 - counter },
        sacrificeSlot: 1,
        target: 'x',
      })
      apply(v, await weave(v, 'x', c, dice()))
    }
    v.combat = true
    const sourceArea = n.effects?.find((e) => e.id === 'dampening-fire')?.casting
    const preset = resolve(v.f, v.r, { ...quickBlast, sourceArea }, [25])
    const planned = await weave(
      v,
      'a',
      { ...aimedBlast, choices: { ...aimedBlast.choices, sourceArea } },
      dice([25]),
    )
    for (const res of [preset, planned]) {
      expect(res.changes.x?.damage ?? 0, ward).toBe(expected)
      expect(unit(res.fight, 'a').spent).toBe(true)
      expect(unit(res.fight, 'x').spent).toBe(expected > 0)
    }
  }
})

test('A6 · only an explicit in-range structure target takes Crushing impact', async () => {
  const v = field()
  v.r.pc.a.magnitude = 4
  apply(
    v,
    await siege(
      v.f,
      v.r,
      {
        kind: 'build',
        id: 'a',
        name: 'Gate',
        barrier: 0,
        material: 0,
        tool: 0,
        crew: 'soldier',
        size: 0,
        risk: false,
        engine: 0,
      },
      dice(),
    ),
  )
  const blast = (c: Partial<Choices>) => cast('blast-fire', { ...c, spend: { damage: 6 } })
  const soldier = await weave(v, 'a', blast({ target: 'x' }), dice([25]))
  expect(soldier.changes.x.damage).toBe(5)
  expect(soldier.fight.site).toMatchObject({ destroyed: false, weak: false })
  await expect(weave(v, 'a', blast({ structure: 'Gate', distance: 11 }), dice())).rejects.toThrow(
    'range',
  )
  await expect(
    weave(v, 'a', blast({ structure: 'Old gate', distance: 1 }), dice()),
  ).rejects.toThrow('position')
  const aimed = blast({ structure: 'Gate', distance: 8 })
  const controls = blastControls(v, aimed.choices)
  expect(controls).toContain('Structure · Gate')
  expect(controls).toContain('Distance to structure')
  const gate = await weave(v, 'a', aimed, dice([25]))
  expect(gate.fight.site?.destroyed).toBe(true)
  expect(gate.changes.x).toBeUndefined()
  expect(gate.lines.join()).toContain('Crushing')
  const exempt = cast('blast-fire', {
    structure: 'Gate',
    distance: 8,
    targets: ['x'],
    ingredient: true,
    spend: { damage: 5, area: 1, exempt: 1 },
    exemptions: { site: 'Gate' },
  })
  const spared = await weave(v, 'a', exempt, dice([25]))
  expect(spared.fight.site).toMatchObject({ destroyed: false, weak: false })
  expect(spared.changes.x.damage).toBe(5)
  expect(spared.lines.join()).toContain('Exempt · Gate')
  const markup = blastControls(v, exempt.choices)
  expect(markup).toContain('Exemption points')
  expect(markup).toContain('Exempt · Gate')
})

test('A18 · direct casts, area centres and prepared releases exclude reserves but allow neutrals', async () => {
  const v = field(false)
  apply(v, await weave(v, 'a', cast('blast-fire', {}, 'prepare'), dice([24])))
  v.combat = true
  unit(v.f, 'x').side = 'reserve'
  const release = cast('blast-fire', { target: 'x' }, 'release')
  expect(blastControls(v, aimedBlast.choices)).not.toContain('>Enemy</option>')
  for (const m of [
    aimedBlast,
    cast('blast-fire', { target: 'x', ingredient: true, exertion: true, spend: { area: 1 } }),
    release,
  ])
    await expect(weave(v, 'a', m, dice())).rejects.toThrow('reserve')
  expect(v.r.pc.a.prepared).toHaveLength(1)
  unit(v.f, 'x').side = 'neutral'
  expect(blastControls(v, aimedBlast.choices)).toContain('>Enemy</option>')
  expect((await weave(v, 'a', release, dice())).changes.x.damage).toBe(1)
})

test('A10 · each fall affects one surviving Unsteady ally and chains Fearful retreats', async () => {
  const v = field()
  for (const id of ['y', 'u', 'w', 'z', 'f', 'g', 'reserve', 'ally']) {
    v.r.npc[id] = { ...v.r.npc.x, profile: ['f', 'g'].includes(id) ? 'rioter' : 'watch' }
    v.r.names[id] = id
    v.distances['x:' + id] = id === 'y' ? 0.5 : 8
  }
  v.f.units = start(v.r).units
  unit(v.f, 'reserve').side = 'reserve'
  unit(v.f, 'ally').side = 'company'
  for (const one of [
    resolve(v.f, v.r, quickBlast, [25]),
    await weave(v, 'a', aimedBlast, dice([25])),
  ]) {
    expect(one.changes.y.retreated).toBe(true)
    expect(one.changes.u).toBeUndefined()
    expect(one.changes.g.retreated).toBe(true)
  }
  v.r.pc.a.magnitude = 2
  const many = await weave(
    v,
    'a',
    cast('blast-fire', { target: 'x', spend: { area: 1, damage: 2 } }),
    dice([25]),
  )
  expect(many.changes.y.damage).toBe(3)
  expect(many.changes.y.retreated).toBeUndefined()
  for (const id of ['u', 'w', 'f', 'g']) expect(many.changes[id].retreated).toBe(true)
  for (const id of ['z', 'reserve', 'ally']) expect(many.changes[id]).toBeUndefined()
})

test('B7 · Force offers only carried ammunition and distinguishes moving an object', async () => {
  const v = field(false)
  const a = v.r.pc.a
  v.r.npc.x.profile = 'guard'
  const c = { ...basic, target: 'a' }
  const controls = renderToStaticMarkup(
    createElement(Targeting, {
      v: { ...v, self: 'a', gm: true, run: async () => {} },
      p: plan(a, 'force', c),
      c,
      change: () => {},
      disabled: false,
    }),
  )
  expect(controls).toContain('value="bolts"')
  expect(controls).not.toContain('value="arrows"')
  for (const item of ['arrows', 'crossbow'])
    await expect(weave(v, 'a', cast('force', { ...c, item }), dice())).rejects.toThrow('ammunition')
  apply(v, await weave(v, 'a', cast('force', c), dice()))
  expect(preview(v.f, v.r, { ...quickBlast, action: 'weapon-crossbow', distance: 5 }).net).toBe(0)
})
test('B7 · prepared Force selects its use on release and honours the ten-yard limit', async () => {
  const v = field(false)
  const a = v.r.pc.a
  v.r.npc.x.profile = 'guard'
  apply(
    v,
    await weave(v, 'a', cast('force', { target: 'a', item: 'bolts' }, 'prepare'), dice([21])),
  )
  const moveObject = await weave(v, 'a', cast('force', { target: 'a' }, 'release'), dice())
  expect(moveObject.changes.a.effects?.[0].item).toBe('')
  apply(v, await weave(v, 'a', cast('force', { target: 'a', item: 'bolts' }, 'release'), dice()))
  const net = (distance: number) =>
    preview(v.f, v.r, { ...quickBlast, action: 'weapon-crossbow', distance }).net
  expect([net(10), net(11)]).toEqual([1, 0])
  delete a.effects[0].rangeYards
  expect([net(10), net(11)]).toEqual([1, 0])
})
test('B7 · Force uses the actual range and only the next matching shot, even on a miss', async () => {
  const v = field(false)
  const b = v.r.pc.b
  v.r.npc.x.profile = 'guard'
  b.worn = b.shield = false
  for (const id of ['crossbow', 'bolts', 'hunting-bow', 'arrows'])
    Object.assign(b, equipStock(b, id, 1, 1))
  const c = cast('force', { target: 'b', item: 'bolts', ingredient: true, spend: { range: 1 } })
  apply(v, await weave(v, 'a', c, dice([21])))
  expect(b.effects[0]).toMatchObject({ id: 'force', item: 'bolts', rangeYards: 20 })
  const shot = { ...quickBlast, pc: 'b', action: 'weapon-crossbow', distance: 20, edge: false }
  const bow = { ...shot, action: 'weapon-hunting-bow' }
  const attacks = actions(b).attacks
  const bolt = attacks.find((t) => t.id === shot.action)!
  const arrow = attacks.find((t) => t.id === bow.action)!
  expect(sheetPlan(b, bolt).net).toBe(0)
  expect(sheetPlan(b, bolt, { forceInRange: true }).net).toBe(1)
  expect(sheetPlan(b, arrow, { forceInRange: true }).net).toBe(0)
  expect(preview(v.f, v.r, shot).net).toBe(1)
  expect(preview(v.f, v.r, bow).net).toBe(0)
  const other = resolve(v.f, v.r, bow, [82])
  expect(settle(v.r, other.changes).b.effects ?? b.effects).toEqual(b.effects)
  for (const distance of [20, 21]) {
    const order = { ...shot, distance }
    expect(preview(v.f, v.r, order).net).toBe(distance === 20 ? 1 : 0)
    const res = resolve(v.f, v.r, order, [82])
    const changes = settle(v.r, res.changes)
    expect(changes.b.effects).toEqual([])
    expect(count({ ...b, ...changes.b }, 'bolts')).toBe(0)
    expect(changes.a?.focus?.id).toBe('')
  }
})
test('B10 · Shaping applies to shelter and declared construction only while active', async () => {
  const v = field(false)
  const a = v.r.pc.a
  const craft = actions(a).checks.find((t) => t.id === 'craft')!
  const context = ['Shaping']
  const shelter = {
    ...initialAttempt,
    pc: 'a',
    participants: ['a'],
    hazard: 'shelter',
    skill: 'craft' as const,
  }
  const build = () => planAttempt(newBook(), careParty(v), shelter)
  expect(build().net).toBe(0)
  apply(v, await weave(v, 'a', cast('shaping', { target: 'a' }), dice()))
  expect(build().net).toBe(1)
  expect(() => planAttempt(newBook(), careParty(v), { ...shelter, context })).toThrow(
    'circumstances',
  )
  expect(sheetPlan(a, craft).net).toBe(0)
  expect(sheetPlan(a, craft, { context }).net).toBe(1)
  expect(
    fieldPlan(careParty(v), 'a', { ...initialField, skill: 'craft', participants: ['a'], context })
      .net,
  ).toBe(1)
  const task = { ...quickBlast, action: 'task', skill: 'craft' as const, context }
  expect(preview(v.f, v.r, task).net).toBe(1)
  a.enlistment.feats.push({ id: 'stitches', name: 'Stitches', choices: [], effect: '' })
  const aid = { ...task, action: 'aid-craft', patient: 'b' }
  expect(() => preview(v.f, v.r, aid)).toThrow('circumstances')
  apply(v, await weave(v, 'a', cast('shaping', {}, 'end'), dice()))
  expect(build().net).toBe(0)
  expect(() => sheetPlan(a, craft, { context })).toThrow('circumstances')
})
test('A4, A15 · Keenness affects one shot and a single shared spear stack', async () => {
  for (const die of [25, 82, 99]) {
    const v = field(false),
      s = v.r.pc.a
    apply(v, await weave(v, 'a', cast('keenness', { target: 'a', item: 'bolts' }), dice()))
    const shot = { ...quickBlast, action: 'weapon-crossbow' }
    const boosted = preview(v.f, v.r, shot).inflict(false)
    const res = resolve(v.f, v.r, shot, [die, die])
    settle(v.r, res.changes)
    apply(v, res)
    expect(count(s, 'bolts')).toBe(19)
    expect(s.effects).toEqual([])
    const next = field()
    next.r.pc.a = s
    expect(preview(next.f, next.r, shot).inflict(false)).toBe(boosted - 1)
  }
  const v = field(false)
  v.r.pc.b = newSoldier(shared(example(false, { special: 'Spear' })))
  for (const [id, item] of [
    ['a', 'bolts'],
    ['b', 'spear-2h'],
  ]) {
    const s = v.r.pc[id]
    apply(v, await weave(v, 'a', cast('keenness', { target: id, item }), dice()))
    const before = count(s, item)
    Object.assign(s, settle(v.r, { [id]: tick(s, 5) })[id])
    expect(count(s, item)).toBe(before - 1)
  }
  expect(actions(v.r.pc.b).attacks.some((t) => t.id.includes('spear'))).toBe(false)
})

const careParty = (v: Field) =>
  Object.fromEntries(
    Object.entries(v.r.pc).map(([k, s]) => [k, { s, combat: false, name: k, owned: true }]),
  )
test('A2 · Affliction prevents healing, stress relief and marks, while lifesaving aid remains legal', async () => {
  const v = field(false),
    b = v.r.pc.b
  Object.assign(b, { damage: 2, stress: 2, restReady: true })
  apply(v, await weave(v, 'a', cast('affliction', { target: 'b' }), dice()))
  expect(firstAid(b, { ok: true, critical: true })).not.toHaveProperty('damage')
  expect(relieveStress(b)).toBe(2)
  expect(() => marked(b, ['craft', '', ''])).toThrow()
  expect(() => fieldPlan(careParty(v), 'b', { ...initialField, kind: 'rest' })).toThrow('sickness')
  const failed = fieldResult(
    careParty(v),
    'b',
    { ...initialField, kind: 'group', skill: 'lore', participants: ['b'] },
    [91, 92],
  )
  expect(failed.changes.b?.['skills.lore.advancement']).toBeUndefined()
  b.damage = 4
  const aid = firstAid(b, { ok: true, critical: true })
  expect(aid).toMatchObject({ damage: 3, scarPending: true })
  expect(aid.stress).toBeUndefined()
  b.conditions.Sick = true
  apply(v, await weave(v, 'a', cast('affliction', {}, 'stop'), dice()))
  expect(b.effects).toEqual([])
  expect(b.conditions.Sick).toBe(true)
})

test('A3 · failed guilt from Broken interrupts focus, paralyses and offers only Misery consequences', async () => {
  const v = field(false),
    s = v.r.pc.a
  Object.assign(s, { stress: 4, guilt: true, focus: { id: 'sense', details: '' } })
  const lost = await weave(v, 'a', cast('', {}, 'guilt'), dice([81, 82]))
  expect(lost.lines.join()).toMatch(/power.*Paralysis/)
  apply(v, lost)
  expect(s).toMatchObject({
    stress: 5,
    trauma: 'Misery',
    recovery: 'hour',
    guilt: false,
    focus: { id: '' },
  })
  Object.assign(s, recoverLost(s, 'Misery'))
  expect(s).toMatchObject({ stress: 3, recovery: 'power' })
  const follow = fieldResult(careParty(v), 'a', { ...initialField, kind: 'follow' }, [81, 82])
  Object.assign(s, follow.changes.a)
  expect(() => consequence(s, 'Cavalier')).toThrow('matching')
  expect(consequence(s, 'Bloodless').serviceFlaws?.at(-1)?.name).toBe('Bloodless')
})

test('A7 · preparing, cancelling, releasing and ending a ritual return only stress actually paid', async () => {
  for (const resilience of [0, 1]) {
    const v = field(false),
      s = v.r.pc.a
    Object.assign(s, { magnitude: 1, resilience, stress: 1 })
    apply(
      v,
      await weave(v, 'a', cast('resistance', { spend: { faster: 2 } }, 'prepare'), dice([25])),
    )
    expect(s.stress).toBe(1 + resilience)
    const cancelled = resolveMagic(s, { action: 'cancel', id: 'resistance', choices: basic })
    expect({ ...s, ...cancelled.changes }).toMatchObject({
      prepared: [],
      stress: 1,
      focus: { id: '' },
    })
    apply(v, await weave(v, 'a', cast('resistance', {}, 'release'), dice()))
    expect(s).toMatchObject({ prepared: [], stress: 1 + resilience, focus: { id: 'resistance' } })
    apply(v, await weave(v, 'a', cast('resistance', {}, 'stop'), dice()))
    expect(s.stress).toBe(1)
    await expect(weave(v, 'a', cast('resistance', {}, 'stop'), dice())).rejects.toThrow('No spell')
  }
})
test('A8 · elapsed hours and Care expire temporary anchors even after death, without healing the maker', async () => {
  const v = field(false),
    s = v.r.pc.a
  apply(
    v,
    await weave(
      v,
      'a',
      cast('blast-fire', {
        target: 'x',
        ingredient: true,
        trigger: 'Crossing',
        spend: { anchor: 1 },
      }),
      dice([42]),
    ),
  )
  s.damage = 5
  const expires = structuredClone(v)
  const permanent = { ...s.anchors[0], condition: 'Other door', permanent: true }
  s.anchors.push(permanent)
  const day = nextDay(s)
  expect(day).toEqual({ anchors: [permanent] })
  const hour = { ...cast('', {}, 'expire'), amount: 3600 }
  for (let i = 0; i < 23; i++) apply(v, await weave(v, 'a', hour, dice()))
  expect(s.anchors).toHaveLength(2)
  const trigger = cast('blast-fire', { target: 'x' }, 'trigger')
  expect((await weave(v, 'a', trigger, dice())).changes.x.damage).toBe(1)
  apply(v, await weave(v, 'a', hour, dice()))
  expect(s.anchors).toEqual([permanent])
  expect(s.damage).toBe(5)
  apply(expires, await weave(expires, 'a', { ...hour, amount: 86400 }, dice()))
  expect(expires.r.pc.a.anchors).toHaveLength(0)
  await expect(weave(expires, 'a', trigger, dice())).rejects.toThrow('anchor')
})

test('A12 · the remaining arm can use a shield or a sword and healing restores the combination', () => {
  const v = field(),
    s = (v.r.pc.b = newSoldier(shared(example(false, { special: 'Shield', shield: 'Ready it' }))))
  Object.assign(s, { damage: 3, injuries: ['Left arm'], shield: true })
  const sword = { ...move, pc: 'b', foe: 'x', distance: 1, action: 'weapon-sword' }
  expect(preview(v.f, v.r, sword).errors.join()).toMatch(/shield/)
  s.shield = false
  expect(preview(v.f, v.r, sword).errors).toEqual([])
  s.shield = true
  for (const id of ['a', 'b']) unit(v.f, id).spent = true
  const defence = { ...sword, action: 'defend' }
  expect(preview(v.f, v.r, defence).reasons.join()).toContain('Shield')
  s.injuries.push('Right arm')
  expect(preview(v.f, v.r, defence).reasons.join()).not.toContain('Shield')
  s.damage = 2
  expect(preview(v.f, v.r, defence).reasons.join()).toContain('Shield')
  unit(v.f, 'b').spent = false
  const recovered = preview(v.f, v.r, sword)
  expect(recovered.errors).toEqual([])
  expect(recovered.reasons.join()).toContain('Shield')
})

test('A13 · Enervation resolves the cost first, then exposes each person in the area once', async () => {
  const v = field(false)
  apply(
    v,
    await weave(
      v,
      'a',
      cast('enervation', {
        exhaust: true,
        spend: { range: 1 },
        target: 'a',
        targets: ['a', 'b', 'x'],
      }),
      dice([25]),
    ),
  )
  expect(v.r.pc.a.conditions).toMatchObject({ Exhausted: true, Sick: true })
  expect(v.r.pc.b.conditions).toMatchObject({ Exhausted: true, Sick: false })
  expect(v.r.npc.x.exhausted).toBe(true)
  expect(v.r.npc.x.sick).not.toBe(true)
})

test('A16 · Hold stops a medic and physical group tasks, while the patient and passive tests remain eligible', async () => {
  const v = field(false)
  apply(v, await weave(v, 'a', cast('hold', { target: 'b' }), dice()))
  const party = careParty(v)
  v.r.pc.a.damage = 2
  v.r.pc.b.damage = 2
  for (const kind of ['aid', 'stitches', 'medicine', 'surgery'] as const)
    expect(() => fieldPlan(party, 'b', { ...initialField, kind, target: 'a' })).toThrow('Held')
  expect(() =>
    fieldPlan(party, 'a', {
      ...initialField,
      kind: 'group',
      participants: ['a', 'b'],
      skill: 'stealth',
    }),
  ).toThrow('Held')
  expect(
    fieldPlan(party, 'b', { ...initialField, kind: 'trauma', trauma: 'Misery' }).test.skill,
  ).toBe('power')
  expect(
    fieldResult(party, 'a', { ...initialField, kind: 'aid', target: 'b' }, [11]).changes.b.damage,
  ).toBe(0)
})

test('A14 · siege impact names and damages the exposed participant, including heavy, huge and custom NPCs', async () => {
  const v = field(),
    n = v.r.npc.x
  const order: SiegeOrder = {
    kind: 'build',
    id: 'a',
    name: 'Wall',
    material: 2,
    barrier: 0,
    tool: 0,
    crew: 'soldier',
    size: 0,
    risk: false,
    engine: 0,
  }
  apply(v, await siege(v.f, v.r, order, dice()))
  const avoid = { ...order, kind: 'avoid' as const, id: 'x', size: 2, affected: 'a' }
  n.profile = 'elephant'
  const view = renderToStaticMarkup(
    createElement(WarPanel, { ...v, gm: true, busy: false, submit: () => {} }),
  )
  expect(view).toContain('Exposed participant')
  expect(view).toContain('>Enemy</option>')
  const hit = await siege(v.f, v.r, avoid, dice([25]))
  expect(hit.title).toContain(v.r.names.x)
  expect(hit.outcome).toBe('Maimed')
  expect(hit.changes.x.damage).toBe(3)
  expect(hit.changes.a).toBeUndefined()
  expect((await siege(v.f, v.r, { ...avoid, avoidance: 'escaped' }, dice())).changes).toEqual({})
  await expect(siege(v.f, v.r, { ...avoid, id: 'a' }, dice())).rejects.toThrow(/size/)
  expect(impactPlan(v.r, 'a', 2).next).toBe(5)
  n.profile = 'bear'
  expect(
    (await siege(v.f, v.r, { ...avoid, size: 1, avoidance: 'hit' }, dice())).changes.x.damage,
  ).toBe(4)
  n.customName = 'Great boar'
  n.customWeapons = [{ name: 'Tusks', hit: 2, crit: 3 }]
  expect(impactPlan(v.r, 'x', 2)).toMatchObject({ custom: true, next: 3 })
  unit(v.f, 'x').side = 'reserve'
  await expect(siege(v.f, v.r, avoid, dice())).rejects.toThrow('target')
})

test('A17 · personal capture offers Lucky, charges failure only, and leaves Company rolls independent', async () => {
  const v = field(),
    s = (v.r.pc.b = newSoldier(shared(example(false, { feat: 46, special: 'Crossbow' }))))
  v.f.war = war()
  s.damage = 4
  v.f.hits = v.f.goal
  const roll = (take: boolean, ...rows: number[][]) =>
    battle(v.f, v.r, { kind: 'roll', captureRisk: { b: take } }, dice(...rows))
  const view = renderToStaticMarkup(
    createElement(WarPanel, { ...v, gm: true, busy: false, submit: () => {} }),
  )
  expect(view).toContain('Risk 1 stress for Lucky')
  expect(capturePlan(s, false).mode).toBe('edge')
  const escaped = await roll(true, [81], [81, 24])
  expect(escaped.fight.war).toMatchObject({ losses: 1, captures: [{ id: 'b', escaped: true }] })
  expect(escaped.changes.b?.stress).toBeUndefined()
  expect(escaped.changes.b?.dyingSuccess).toBeUndefined()
  const caught = await roll(true, [81], [81, 91])
  expect(caught.changes.b.stress).toBe(1)
  expect(unit(caught.fight, 'b').side).toBe('reserve')
  const declined = await roll(false, [81], [81])
  expect(declined.changes.b?.stress).toBeUndefined()
  expect(unit(declined.fight, 'b').side).toBe('reserve')
  s.stress = 4
  expect(capturePlan(s, true).mode).toBe('normal')
  expect((await roll(true, [23], [81])).changes.b?.stress).toBeUndefined()
  s.stress = 0
  s.battleEdge = true
  expect((await roll(true, [81], [81, 24])).changes.b.battleEdge).toBe(false)
})
test.each([false, true])(
  'army and visible attacks share the same allowance in either order · army first %s',
  async (armyFirst) => {
    const v = field(),
      { r } = v
    v.f.war = war()
    r.npc.x.profile = 'guard'
    for (const id of ['a', 'b']) unit(v.f, id).spent = true
    const block = { ...move, action: 'defend', pc: 'a', foe: 'x', edge: false }
    if (armyFirst) {
      apply(v, await battle(v.f, r, front, dice([25])))
      expect(options(v.f, r, 'a', 'x').map((o) => o.key)).not.toContain('defend')
      for (const action of ['defend', 'take'])
        expect(() => resolve(v.f, r, { ...block, action }, [25])).toThrow('already faced')
      expect(() =>
        referee(v.f, r, { actor: 'x', target: 'a', action: 'miss', piercing: false, severity: 1 }),
      ).toThrow('already faced')
      expect(options(v.f, r, 'b', 'x').map((o) => o.key)).toContain('defend')
    } else {
      apply(v, resolve(v.f, r, block, [25]))
      await expect(battle(v.f, r, front, dice())).rejects.toThrow('exposed')
    }
    expect(unit(v.f, 'a').attacksFaced).toBe(1)
    expect(battleOdds(v.f, r).remaining).toEqual(['b'])
  },
)
test('a compulsory melee counter fills one slot, severe pressure allows one more, and a new round clears both', async () => {
  const v = field(),
    { r } = v
  v.f.war = { ...war(), outnumbered: true }
  unit(v.f, 'b').spent = true
  const sword = actions(r.pc.a).attacks.find((x) => !x.ranged)!
  const order = { ...move, pc: 'a', foe: 'x', action: sword.id, edge: false }
  const p = preview(v.f, r, order)
  expect(p.reply).toBe(true)
  apply(v, resolve(v.f, r, order, p.mode === 'snag' ? [87, 86] : [87]))
  expect(unit(v.f, 'a')).toMatchObject({ attackResult: 'miss', attacksFaced: 1 })
  expect(pressure(v.f, r, 'a')).toBe(1)
  apply(v, await battle(v.f, r, front, async (n) => Array(n).fill(25)))
  expect(pressure(v.f, r, 'a')).toBe(0)
  await expect(battle(v.f, r, front, dice())).rejects.toThrow('exposed')
  for (let i = 0; i < 2; i++)
    apply(v, await battle(v.f, r, { ...front, id: 'b' }, async (n) => Array(n).fill(25)))
  apply(v, await battle(v.f, r, { kind: 'roll' }, dice([42])))
  apply(v, advance(v.f, r))
  expect(pressure(v.f, r, 'a')).toBe(2)
  expect(unit(v.f, 'a').attackResult).toBeUndefined()
})
test.each(['hit', 'miss'] as const)(
  'mixed follow-ups require review whichever result came first · %s',
  async (first) => {
    const v = field(),
      { r } = v
    v.f.war = war()
    const ruling = { actor: 'a', target: 'x', piercing: false, severity: 1 }
    apply(v, referee(v.f, r, { ...ruling, action: first }))
    v.f.bonus = 'a'
    apply(v, referee(v.f, r, { ...ruling, action: first === 'hit' ? 'miss' : 'hit' }))
    v.f.hits = v.f.goal
    expect(battleOdds(v.f, r).pending).toEqual(['a'])
    await expect(battle(v.f, r, { kind: 'roll' }, dice())).rejects.toThrow('mixed')
    expect(battleOdds(v.f, r, { a: 'both' })).toMatchObject({ hit: 1, miss: 1, net: 1 })
    expect(battleOdds(v.f, r, { a: 'miss' })).toMatchObject({ hit: 0, miss: 1, net: 0 })
    const res = await battle(v.f, r, { kind: 'roll', tally: { a: 'hit' } }, dice([65, 43]))
    expect(res.lines.join(' ')).toContain('GM counts hit')
    expect(battleOdds(res.fight, r)).toMatchObject({ pending: [], hit: 1, miss: 0 })
    expect(res.fight.war?.wins).toBe(1)
  },
)
const position: SiegeOrder = {
  kind: 'build',
  name: 'South wall',
  id: 'a',
  crew: 'soldier',
  engine: 0,
  tool: 0,
  barrier: 0,
  material: 1,
  risk: false,
  size: 0,
}
test('carried, exhausted and supplied tools, no-test door and impossible bare-handed attempt', async () => {
  const v = field(),
    s = v.r.pc.a
  apply(v, await siege(v.f, v.r, position, dice()))
  s.stock = [
    { id: 'pick', name: 'Pick', quantity: 0, lb: 5 },
    { id: 'shovel', name: 'Shovel', quantity: 1, lb: 5 },
  ]
  s.battleEdge = true
  const open = { ...position, kind: 'break' as const, tool: 2 }
  await expect(siege(v.f, v.r, open, dice())).rejects.toThrow('carried')
  expect((await siege(v.f, v.r, { ...open, supplied: true }, dice())).fight.site?.breached).toBe(
    true,
  )
  s.stock.push({ id: 'loot-1', name: 'Mattock', quantity: 1, lb: 4 })
  const result = await siege(v.f, v.r, open, dice())
  expect(result.fight.site?.breached).toBe(true)
  expect(result.lines.join(' ')).toContain('Mattock')
  expect(result.changes).toEqual({})
  expect(result.approach).toBeUndefined()
  apply(v, await siege(v.f, v.r, { ...position, name: 'Stone', barrier: 3 }, dice()))
  await expect(siege(v.f, v.r, { ...open, tool: 1, supplied: true }, dice())).rejects.toThrow(
    'capable',
  )
})
test('barrier progress, changing tools and the choice of time or double progress on a critical success', async () => {
  const v = field()
  apply(v, await siege(v.f, v.r, { ...position, barrier: 1 }, dice()))
  const order = { ...position, kind: 'break' as const }
  expect((await siege(v.f, v.r, order, dice([1]))).fight.site?.successes).toBe(2)
  apply(v, await siege(v.f, v.r, { ...order, quick: true }, dice([1])))
  expect(v.f.site?.successes).toBe(1)
  const maul = { ...order, tool: 1, supplied: true }
  await expect(siege(v.f, v.r, maul, dice())).rejects.toThrow('prior successes')
  apply(v, await siege(v.f, v.r, { ...maul, keep: 1 }, dice([13])))
  expect(v.f.site?.breached).toBe(true)
})
test('engine days require confirmation, are shared across positions and advance selected Care calendars only once', async () => {
  const v = field(),
    { r } = v
  apply(v, await siege(v.f, r, position, dice()))
  r.pc.a.skills.command.rating = 35
  r.pc.a.skills.craft.rating = 60
  r.pc.a.dailyUses = ['test']
  const order = { ...position, kind: 'fire' as const, engine: 1, day: 1, advance: ['a'] }
  await expect(siege(v.f, r, order, dice())).rejects.toThrow('full day')
  const fire = { ...order, fullDay: true }
  apply(v, await siege(v.f, r, fire, dice([52])))
  expect(r.pc.a).toMatchObject({ days: 1, dailyUses: [], restReady: false })
  expect(r.pc.a.skills.command.advancement).toBe(true)
  expect(v.f.site).toMatchObject({ weak: false, day: 1 })
  apply(v, await siege(v.f, r, { ...position, name: 'Gate' }, dice()))
  await expect(siege(v.f, r, { ...fire, engine: 0 }, dice())).rejects.toThrow('already tested')
  await expect(siege(v.f, r, { ...fire, engineName: 'Second' }, dice())).rejects.toThrow(
    'already advanced',
  )
  apply(v, await siege(v.f, r, { ...fire, engineName: 'Second', advance: ['b'] }, dice([18])))
  expect(r.pc.a.days).toBe(1)
  expect(r.pc.b.days).toBe(1)
  expect(v.f.site?.weak).toBe(true)
  apply(v, await siege(v.f, r, { ...position, kind: 'select' }, dice()))
  expect(v.f.site).toMatchObject({ name: position.name, weak: false, day: 1 })
  expect(v.f.site?.others?.[0]).toMatchObject({ name: 'Gate', weak: true })
  await expect(siege(v.f, r, position, dice())).rejects.toThrow('distinct name')
  apply(v, await siege(v.f, r, { ...fire, day: 2 }, dice([21])))
  expect(r.pc.a.days).toBe(2)
  expect(v.f.site).toMatchObject({ weak: true, day: 2 })
})
test('a broken engine stays broken across sections and replacement cannot give a second test today', async () => {
  const v = field()
  apply(v, await siege(v.f, v.r, position, dice()))
  const fire = {
    ...position,
    kind: 'fire' as const,
    fullDay: true,
    day: 1,
    crew: 'enemy',
    affected: 'a',
  }
  apply(v, await siege(v.f, v.r, fire, dice([1])))
  apply(v, await siege(v.f, v.r, { ...position, name: 'Tower' }, dice()))
  await expect(siege(v.f, v.r, { ...fire, day: 2 }, dice())).rejects.toThrow('replacement')
  apply(v, await siege(v.f, v.r, { ...fire, kind: 'repair' }, dice()))
  await expect(siege(v.f, v.r, fire, dice())).rejects.toThrow('already tested')
})
test('under a castle or using sorcery, agreed impact does not fire, break or advance an engine', async () => {
  const v = field()
  apply(v, await siege(v.f, v.r, { ...position, material: 2 }, dice()))
  const m = { ...position, kind: 'impact' as const, source: 0, result: 'success' as const }
  await expect(siege(v.f, v.r, m, dice())).rejects.toThrow('week')
  await expect(siege(v.f, v.r, { ...m, source: 1, result: undefined }, dice())).rejects.toThrow(
    'agreed',
  )
  apply(v, await siege(v.f, v.r, { ...m, week: true }, dice()))
  expect(v.f.site).toMatchObject({ weak: true, destroyed: false, day: 0 })
  const spell = await siege(v.f, v.r, { ...m, source: 1 }, dice())
  expect(spell.outcome).toBe('Shattering')
  apply(v, await siege(v.f, v.r, { ...m, source: 2 }, dice()))
  expect(v.f.site).toMatchObject({ destroyed: true, broken: false, day: 0 })
})
test('NPC Luck benefits allies and hurts enemies on both engine and avoidance rolls', async () => {
  const v = field()
  apply(v, await siege(v.f, v.r, position, dice()))
  const dodge = { ...position, kind: 'avoid' as const, id: 'x', affected: 'a', risk: true }
  v.r.pc.a.battleEdge = true
  const hit = await siege(v.f, v.r, dodge, dice([15, 90]))
  expect(hit.changes.x.damage).toBe(5)
  expect(hit.changes.a.battleEdge).toBe(false)
  unit(v.f, 'x').side = 'company'
  expect((await siege(v.f, v.r, dodge, dice([15, 90]))).outcome).toBe('Avoided')
  const fire = {
    ...position,
    kind: 'fire' as const,
    fullDay: true,
    day: 1,
    affected: 'a',
    engine: 1,
  }
  for (const crew of ['ally', 'enemy']) {
    const res = await siege(v.f, v.r, { ...fire, crew }, dice([20]))
    expect(res.fight.site?.weak).toBe(crew === 'ally')
  }
})
test('0.10.0 positions keep their progress, clock and broken engine after adding another section', async () => {
  const v = field()
  v.f.site = {
    name: 'Old tower',
    weak: true,
    material: 1,
    barrier: 3,
    successes: 2,
    breached: false,
    destroyed: false,
    day: 7,
    broken: true,
  }
  apply(v, await siege(v.f, v.r, position, dice()))
  const fire = { ...position, kind: 'fire' as const, day: 8, fullDay: true }
  await expect(siege(v.f, v.r, fire, dice())).rejects.toThrow('replacement')
  apply(v, await siege(v.f, v.r, { ...position, kind: 'select', name: 'Old tower' }, dice()))
  expect(v.f.site).toMatchObject({ weak: true, successes: 2, day: 7, broken: true })
  const tool = { ...position, kind: 'break' as const, tool: 2, supplied: true }
  await expect(siege(v.f, v.r, tool, dice())).rejects.toThrow('prior successes')
  apply(v, await siege(v.f, v.r, { ...tool, keep: 2 }, dice([19])))
  expect(v.f.site?.breached).toBe(true)
})
test('a broken tool is unavailable and neutral NPCs need a ruling', async () => {
  const v = field()
  apply(v, await siege(v.f, v.r, position, dice()))
  v.r.pc.a.stock = [{ id: 'maul', name: 'Maul', quantity: 1, lb: 5 }]
  unit(v.f, 'a').broken = ['maul']
  await expect(siege(v.f, v.r, { ...position, kind: 'break', tool: 1 }, dice())).rejects.toThrow(
    'carried',
  )
  const dodge = { ...position, kind: 'avoid' as const, id: 'x' }
  await expect(siege(v.f, v.r, dodge, dice())).rejects.toThrow('most affected')
  unit(v.f, 'x').side = 'neutral'
  await expect(siege(v.f, v.r, dodge, dice())).rejects.toThrow('neutral')
  expect((await siege(v.f, v.r, { ...dodge, avoidance: 'escaped' }, dice())).changes).toEqual({})
})
test('the board warns before a compulsory melee counter can exceed the normal allowance', () => {
  const v = field()
  v.f.war = war()
  unit(v.f, 'a').attacksFaced = 1
  const attack = {
    ...move,
    pc: 'a',
    foe: 'x',
    action: actions(v.r.pc.a).attacks.find((x) => !x.ranged)!.id,
  }
  const p = preview(v.f, v.r, attack)
  expect(p.reply).toBe(true)
  expect(p.reasons.join(' ')).toContain('automatic melee counter')
  v.f.war = null
  expect(preview(v.f, v.r, attack).reasons.join(' ')).not.toContain('automatic melee counter')
})

const anchorField = async (index = 3) => {
  const v = field(false)
  apply(
    v,
    await weave(
      v,
      'a',
      cast('blast-fire', {
        target: 'x',
        time: index,
        trigger: 'Door opens',
        spend: { anchor: index },
      }),
      dice([24]),
    ),
  )
  return v
}
const working = (days: number, helpers: string[] = [], elapse = false): Cast => ({
  ...cast('blast-fire', {}, 'work'),
  index: 0,
  work: { days, helpers, elapse },
})
test('work requires elapsed days and a knowledgeable assistant. One finished period buys one point', async () => {
  const v = await anchorField(),
    s = v.r.pc.a
  const improve = cast('blast-fire', { spend: { anchor: 3, damage: 1 } }, 'improve')
  await expect(weave(v, 'a', improve, dice())).rejects.toThrow('work')
  await expect(weave(v, 'a', working(5, ['b'], true), dice())).rejects.toThrow('assistants')
  v.r.pc.b = structuredClone(s)
  await expect(weave(v, 'a', working(1, ['b', 'b'], true), dice())).rejects.toThrow('assistants')
  await expect(weave(v, 'a', working(1, ['a'], true), dice())).rejects.toThrow('assistants')
  await expect(weave(v, 'a', working(1), dice())).rejects.toThrow('elapsed')
  Object.assign(s, tick(s, 2 * 86400))
  expect(elapsedWorkDays(s, s.anchors[0])).toBe(2)
  apply(v, await weave(v, 'a', working(2, ['b']), dice()))
  expect(s.anchors[0].days).toBe(28)
  expect(anchorWork(s.anchors[0])).toMatchObject({ done: 4, required: 10, ready: false })
  expect(elapsedWorkDays(s, s.anchors[0])).toBe(0)
  await expect(weave(v, 'a', working(4, ['b'], true), dice())).rejects.toThrow('days')
  apply(v, await weave(v, 'a', working(3, ['b'], true), dice()))
  expect(s.anchors[0].days).toBe(25)
  expect(s.days).toBe(0)
  expect(v.r.pc.b.stress).toBe(1)
  expect(anchorWork(s.anchors[0]).ready).toBe(true)
  await expect(weave(v, 'a', working(1), dice())).rejects.toThrow('increase')
  await expect(
    weave(v, 'a', cast('blast-fire', { spend: { anchor: 3, damage: 2 } }, 'improve'), dice()),
  ).rejects.toThrow('exactly')
  apply(v, await weave(v, 'a', improve, dice()))
  expect(s.anchors[0].choices.spend.damage).toBe(1)
  expect(anchorWork(s.anchors[0])).toMatchObject({ period: '1 month', required: 30, done: 0 })
  await expect(weave(v, 'a', improve, dice())).rejects.toThrow('work')
  expect(
    (await weave(v, 'a', cast('blast-fire', { target: 'x' }, 'trigger'), dice())).changes.x.damage,
  ).toBe(2)
})
test('divide the last session exactly, even across three or four workers', async () => {
  for (const helpers of [
    ['b', 'c'],
    ['b', 'c', 'd'],
  ]) {
    const v = await anchorField()
    const s = v.r.pc.a
    for (const id of helpers) {
      v.r.pc[id] = structuredClone(s)
      v.r.names[id] = id
    }
    const duration = 10 / (1 + helpers.length)
    await expect(
      weave(v, 'a', working(Math.ceil(duration), helpers, true), dice()),
    ).rejects.toThrow('days')
    apply(v, await weave(v, 'a', working(duration, helpers, true), dice()))
    expect(s.anchors[0].days).toBeCloseTo(30 - duration)
    expect(elapsedWorkDays(s, s.anchors[0])).toBe(0)
    expect(anchorWork(s.anchors[0])).toMatchObject({ done: 10, ready: true })
  }
})
test('anchor work respects expiry, permits three helpers and never extrapolates after the sixth increase', async () => {
  const v = await anchorField(1),
    s = v.r.pc.a
  await expect(weave(v, 'a', working(10, [], true), dice())).rejects.toThrow('expires')
  s.anchors[0].permanent = true
  for (const id of ['b', 'c', 'd', 'e']) {
    v.r.pc[id] = structuredClone(s)
    v.r.names[id] = id
  }
  await expect(weave(v, 'a', working(1, ['b', 'c', 'd', 'e']), dice())).rejects.toThrow('three')
  apply(v, await weave(v, 'a', working(1, ['b', 'c', 'd']), dice()))
  expect(anchorWork(s.anchors[0]).done).toBe(4)
  expect(
    Array.from(
      { length: 7 },
      (_, later) => anchorWork({ ...s.anchors[0], work: undefined, later }).period,
    ),
  ).toEqual(['10 days', '1 month', '3 months', '1 year', '3 years', '10 years', undefined])
  s.anchors[0].later = 6
  delete s.anchors[0].work
  await expect(weave(v, 'a', working(1), dice())).rejects.toThrow('GM')
  const order = working(1)
  order.work!.required = 5000
  await expect(weave(v, 'a', order, dice(), undefined, false)).rejects.toThrow('GM')
  apply(v, await weave(v, 'a', order, dice()))
  expect(anchorWork(s.anchors[0]).required).toBe(5000)
  v.combat = true
  await expect(weave(v, 'a', order, dice())).rejects.toThrow('outside combat')
})
test('permanence collects the agreed ten Power and no second payment', async () => {
  const v = await anchorField(),
    s = v.r.pc.a
  v.r.pc.b = structuredClone(s)
  const a = s.skills.power.rating
  const m = { ...cast('blast-fire', { assistants: ['b'] }, 'permanent'), shares: [7, 3] }
  for (const shares of [[5, 4], [0, 10], [11, -1], [10], [5.5, 4.5]])
    await expect(weave(v, 'a', { ...m, shares }, dice())).rejects.toThrow('10 Power')
  apply(v, await weave(v, 'a', m, dice()))
  expect(s.skills.power.rating).toBe(a - 7)
  expect(v.r.pc.b.skills.power.rating).toBe(a - 3)
  await expect(weave(v, 'a', m, dice())).rejects.toThrow('Already permanent')
})
test('permanent triggers are GM decisions once a round, independent of temporary expiry, maker and action', async () => {
  const v = await anchorField(),
    s = v.r.pc.a
  s.anchors.unshift({ ...structuredClone(s.anchors[0]), days: 1 / 86400 })
  s.anchors[1].permanent = true
  v.combat = true
  s.damage = 5
  v.distances['a:x'] = 50
  expect(pendingAnchors(v.f, v.r)).toHaveLength(1)
  const markup = renderToStaticMarkup(
    createElement(AnchorRound, { field: v, disabled: false, send: async () => {} }),
  )
  expect(markup).toContain('Door opens')
  const m = { ...cast('blast-fire', { target: 'x', distance: 1 }, 'trigger'), index: 1 }
  await expect(weave(v, 'a', m, dice(), undefined, false)).rejects.toThrow('GM')
  const activation = await weave(v, 'a', m, dice())
  expect(activation.changes.x.damage).toBe(1)
  expect(activation.lines.join()).not.toContain('Door opens')
  expect(unit(activation.fight, 'a').spent).toBe(false)
  apply(v, activation)
  expect(pendingAnchors(v.f, v.r)).toHaveLength(0)
  Object.assign(s, tick(s, 5))
  expect(s.anchors).toHaveLength(1)
  await expect(weave(v, 'a', { ...m, index: 0 }, dice())).rejects.toThrow('already reviewed')
  for (const u of v.f.units) u.spent = true
  apply(v, advance(v.f, v.r))
  expect(pendingAnchors(v.f, v.r)).toHaveLength(1)
  const decline = cast('blast-fire', {}, 'skipTrigger')
  apply(v, await weave(v, 'a', decline, dice()))
  await expect(weave(v, 'a', { ...m, index: 0 }, dice())).rejects.toThrow('already reviewed')
  expect(v.r.npc.x.damage).toBe(0)
})
test('the maker entering a new field cannot change an existing anchor’s strength against Magnitude', async () => {
  const v = await anchorField(1)
  const s = v.r.pc.a
  s.field = 'impeding'
  v.r.npc.x.magnitude = 1
  const tap = cast('blast-fire', { target: 'x' }, 'trigger')
  expect((await weave(v, 'a', tap, dice())).changes.x?.damage ?? 0).toBe(0)
  const older = await anchorField()
  older.r.pc.a.field = 'unstable'
  older.r.npc.x.magnitude = 2
  expect((await weave(older, 'a', tap, dice())).changes.x?.damage ?? 0).toBe(0)
})
test('a later point cannot combine mutually exclusive fog and liquid effects', async () => {
  const v = field(false)
  const id = 'water-talent'
  apply(
    v,
    await weave(
      v,
      'a',
      cast(id, { time: 4, trigger: 'Contact', spend: { anchor: 3, fog: 1 } }),
      dice([23]),
    ),
  )
  apply(v, await weave(v, 'a', { ...working(10, [], true), id }, dice()))
  await expect(
    weave(v, 'a', cast(id, { spend: { anchor: 3, fog: 1, volume: 1 } }, 'improve'), dice()),
  ).rejects.toThrow('exactly')
  expect(anchorWork(v.r.pc.a.anchors[0]).ready).toBe(true)
})
test('private key confirmation stores no true name or secret text on the anchor or shared result', async () => {
  const v = field(false)
  const secret = 'Unspoken identity'
  const res = await weave(
    v,
    'a',
    cast('blast-fire', {
      ingredient: true,
      keyed: 'name',
      trigger: secret,
      note: secret,
      spend: { anchor: 1 },
    }),
    dice([13]),
  )
  expect(JSON.stringify(res)).not.toContain(secret)
  expect(res.changes.a.anchors?.[0].choices.keyed).toBe('name')
})
test('unstable control uses only the kept die and adds exactly two points to real spell effects', async () => {
  const v = field(false),
    s = v.r.pc.a
  s.field = 'unstable'
  s.battleEdge = true
  const m = cast('blast-fire', { target: 'x', ingredient: true, mode: 'edge' })
  let asked = 0
  const run = (roll: number[]) =>
    weave(v, 'a', m, dice(roll), undefined, true, undefined, async (_actor, req, die) => {
      asked++
      expect(req.id).toBe('blast-fire')
      expect(die).toBe(13)
      return { damage: 2 }
    })
  expect((await run([85, 24])).changes.x.damage).toBe(1)
  expect(asked).toBe(0)
  const res = await run([82, 13])
  expect(res.changes.x.damage).toBe(3)
  expect(asked).toBe(1)
  expect(res.changes.a.spent).toEqual(['blast-fire'])
  const withBonus = { ...m, bonus: { damage: 2 } }
  expect((await weave(v, 'a', withBonus, dice([82, 13]))).changes).toEqual(res.changes)
  await expect(weave(v, 'a', withBonus, dice([85, 24]))).rejects.toThrow('odd kept')
  for (const bonus of [{ damage: 3 }, { damage: 1 }, { bad: 2 }] as Record<string, number>[])
    await expect(weave(v, 'a', { ...m, bonus }, dice([82, 13]))).rejects.toThrow('odd kept')
  await expect(weave(v, 'a', m, dice([82, 13]))).rejects.toThrow('Assign')
})
test('the odd bonus follows the final retry, honors failures and cannot be claimed outside the field', async () => {
  const v = field(false),
    s = v.r.pc.a
  s.field = 'unstable'
  s.seasoned = true
  s.serviceFeats = [
    { name: 'Sorcerer', id: 'sorcerer', choices: [], effect: '' },
    { name: 'Stubborn', id: 'stubborn', choices: [], effect: '' },
  ]
  const m = { ...cast('blast-fire', { target: 'x', ingredient: true }), bonus: { damage: 2 } }
  await expect(
    weave(v, 'a', m, dice([85], [24]), undefined, true, async () => true),
  ).rejects.toThrow('odd kept')
  const retry = await weave(v, 'a', m, dice([82], [13]), undefined, true, async () => true)
  expect(retry.changes.x.damage).toBe(3)
  const failed = await weave(v, 'a', m, dice([85]))
  expect(failed.outcome).toContain('Awry')
  expect(failed.changes.x).toBeUndefined()
  s.field = 'ordinary'
  await expect(
    weave(v, 'a', { ...m, choices: { ...m.choices, spend: { damage: 1 } } }, dice([13])),
  ).rejects.toThrow('odd kept')
})
test('unstable area includes newly affected actors and a prepared spell retains the allocation without rerolling', async () => {
  const v = field(),
    s = v.r.pc.a
  s.field = 'unstable'
  const m = { ...cast('blast-fire', { target: 'x', ingredient: true }), bonus: { area: 1 } }
  const res = await weave(v, 'a', m, dice([13]))
  expect(res.changes.b.damage).toBe(1)
  v.combat = false
  const prep = await weave(v, 'a', { ...m, action: 'prepare', bonus: { damage: 2 } }, dice([13]))
  apply(v, prep)
  expect(JSON.parse(s.prepared[0].formula!).spend.damage).toBe(2)
  const release = cast('blast-fire', { target: 'x' }, 'release')
  await expect(weave(v, 'a', { ...release, bonus: m.bonus }, dice())).rejects.toThrow('No unstable')
  const hit = await weave(v, 'a', release, dice())
  expect(hit.changes.x.damage).toBe(3)
})
test('two sorcerers must choose each other, confirm simultaneity and spend both blend costs', async () => {
  const v = field(),
    { r } = v
  r.pc.b = structuredClone(r.pc.a)
  const c = { ingredient: true, spend: { blend: 1 }, simultaneous: true }
  const first = cast('sense', { ...c, partner: 'b', blendWith: 'blast-fire' })
  const second = cast('blast-fire', { ...c, partner: 'a', blendWith: 'sense', target: 'x' })
  await expect(
    weave(v, 'a', { ...first, choices: { ...first.choices, simultaneous: false } }, dice()),
  ).rejects.toThrow('same time')
  apply(v, await weave(v, 'a', first, dice([24])))
  expect(unit(v.f, 'a').spent).toBe(true)
  expect(r.pc.a.blends).toHaveLength(1)
  const later = { ...v, f: { ...v.f, round: v.f.round + 1 } }
  expect((await weave(later, 'b', second, dice([24]))).outcome).not.toContain('Blended')
  expect(
    (await weave(v, 'b', { ...second, choices: { ...second.choices, partner: 'b' } }, dice([24])))
      .outcome,
  ).not.toContain('Blended')
  const res = await weave(v, 'b', second, dice([24]))
  expect(res.outcome).toContain('GM resolves')
  apply(v, res)
  expect(unit(v.f, 'b').spent).toBe(true)
  expect(r.pc.a.spent).toEqual(['sense'])
  expect(r.pc.b.spent).toEqual(['blast-fire'])
  expect(r.pc.a.blends).toHaveLength(0)
  expect(r.npc.x.damage).toBe(0)
})
test('closing an unpaired blend refunds no cost and never applies its effect', async () => {
  const v = field(false)
  apply(
    v,
    await weave(
      v,
      'a',
      cast('sense', { ingredient: true, spend: { blend: 1 }, blendWith: 'blast-fire' }),
      dice([23]),
    ),
  )
  apply(v, await weave(v, 'a', cast('sense', {}, 'clearBlend'), dice()))
  expect(v.r.pc.a.blends).toEqual([])
  expect(v.r.pc.a.spent).toEqual(['sense'])
  expect(v.r.pc.a.effects).toEqual([])
})

// Playtest 3.1 · 0.12.1 audit
test.each([false, true])(
  'Blast costs one action whether the target has acted (%s) or not',
  async (acted) => {
    const v = field(),
      r = v.r
    unit(v.f, 'b').spent = acted
    apply(v, await weave(v, 'a', cast('blast-fire', { target: 'b' }), dice()))
    unit(v.f, 'x').spent = true
    if (acted) apply(v, advance(v.f, r))
    expect(options(v.f, r, 'b', 'x').map((o) => o.key)).toEqual(['skip'])
    apply(v, resolve(v.f, r, { ...move, pc: 'b', foe: 'x', action: 'skip' }))
    expect(r.pc.b.damage).toBe(0)
    expect(unit(v.f, 'b').spent).toBe(true)
    unit(v.f, 'a').spent = unit(v.f, 'x').spent = true
    apply(v, advance(v.f, r))
    expect(options(v.f, r, 'b', 'x').map((o) => o.key)).toContain('pass')
  },
)
test('Blast preserves the Resilient response on a ready soldier', async () => {
  const v = field(),
    r = v.r
  r.pc.b.enlistment.feats.push({ id: 'resilient', name: 'Resilient', choices: [], effect: '' })
  apply(v, await weave(v, 'a', cast('blast-fire', { target: 'b' }), dice()))
  apply(v, resolve(v.f, r, { ...move, pc: 'b', foe: 'x', action: 'resist-stun' }, [12]))
  expect(r.pc.b.damage).toBe(0)
  expect(unit(v.f, 'b').spent).toBe(false)
})
test('Blast leaves a conscious Dying sorcerer unable to use their preparation until saved', async () => {
  const v = field(false),
    s = v.r.pc.a
  v.r.pc.b = structuredClone(s)
  apply(v, await weave(v, 'a', cast('blast-fire', {}, 'prepare'), dice([24])))
  s.damage = 3
  apply(v, await weave(v, 'b', cast('blast-fire', { target: 'a' }), dice()))
  expect(s.damage).toBe(4)
  expect(s.prepared).toHaveLength(1)
  const release = cast('blast-fire', { target: 'x' }, 'release')
  await expect(weave(v, 'a', release, dice())).rejects.toThrow('Incapacitated')
  Object.assign(s, firstAid(s, { ok: true, critical: false }))
  apply(v, await weave(v, 'a', release, dice()))
  expect(s.prepared).toEqual([])
})
test.each(['held', 'unconscious', 'dying'])(
  'Ignite resolves the other targets when one is %s',
  async (state) => {
    const v = field(false),
      { a, b } = v.r.pc
    a.worn = a.shield = false
    if (state === 'held') {
      v.r.names.c = 'Other caster'
      v.r.pc.c = structuredClone(a)
      apply(v, await weave(v, 'c', cast('hold', { target: 'b' }), dice()))
    } else if (state === 'unconscious') b.unconscious = true
    else b.damage = 4
    const res = await weave(
      v,
      'a',
      cast('fire-talent', { target: 'b', targets: ['a'], note: 'Ignite' }),
      dice([1]),
    )
    apply(v, res)
    expect(b.damage).toBe(state === 'dying' ? 5 : 2)
    expect(a.damage).toBe(0)
    expect(res.lines.join(' ')).toContain('cannot respond')
  },
)
test.each([
  [1, 0, 3],
  [24, 1, 2],
  [85, 2, 1],
  [99, 3, 0],
])('Fire Talent reverses NPC Luck for enemies on %i', async (die, ally, enemy) => {
  for (const friendly of [true, false]) {
    const v = field()
    unit(v.f, 'x').side = friendly ? 'company' : 'opposition'
    v.distances['x:b'] = 3
    const spell = cast('fire-talent', { target: 'x', note: 'Ignite', fireLuck: { x: { pc: 'b' } } })
    const hit = await weave(v, 'a', spell, dice([die]))
    apply(v, hit)
    expect(v.r.npc.x.damage).toBe(friendly ? ally : enemy)
    expect(hit.lines.join(' ')).toContain('Friend')
  }
})
test('Ignite shows the NPC Luck choice and spends the selected soldier’s Edge once', async () => {
  const v = field(false),
    { a, b } = v.r.pc
  b.battleEdge = true
  const spell = cast('fire-talent', {
    target: 'x',
    note: 'Ignite',
    fireLuck: { x: { pc: 'b', enemy: false, risk: true } },
  })
  const html = renderToStaticMarkup(
    createElement(Targeting, {
      v: { ...v, self: 'a', gm: true, run: async () => {} },
      p: plan(a, spell.id, spell.choices),
      c: spell.choices,
      change: () => {},
      disabled: false,
    }),
  )
  expect(html).toContain('Most affected soldier')
  expect(html).toContain('Company victory')
  apply(v, await weave(v, 'a', spell, dice([82, 1])))
  expect(v.r.npc.x.damage).toBe(0)
  expect(b.battleEdge).toBe(false)
  expect(b.stress).toBe(0)
})
test('Ignite skips NPC Luck when Hold or Dampening prevents a response', async () => {
  for (const id of ['hold', 'dampening-fire']) {
    const v = field(false)
    v.r.pc.b = structuredClone(v.r.pc.a)
    apply(v, await weave(v, 'b', cast(id, { target: 'x' }), dice()))
    const sourceArea = v.r.npc.x.effects?.find((e) => e.id === 'dampening-fire')?.casting
    apply(
      v,
      await weave(v, 'a', cast('fire-talent', { target: 'x', note: 'Ignite', sourceArea }), dice()),
    )
    expect(v.r.npc.x.damage).toBe(id === 'hold' ? 2 : 0)
  }
})

test.each(['trigger', 'item'] as const)(
  'Dispel checks the current spell before consuming an anchor via %s',
  async (action) => {
    const v = field(false),
      s = v.r.pc.a
    v.r.pc.b = structuredClone(s)
    apply(
      v,
      await weave(
        v,
        'a',
        cast('dispel', {
          time: 1,
          spend: { anchor: 1 },
          trigger: 'Gate',
          activation: action === 'item' ? 'item' : 'condition',
        }),
        dice([24]),
      ),
    )
    apply(v, await weave(v, 'a', cast('protection'), dice()))
    const activate = (target: string) =>
      weave(
        v,
        'a',
        { ...cast('dispel', { target, counterId: 'protection' }, action), target: 'a' },
        dice(),
      )
    v.combat = true
    const before = structuredClone(v)
    await expect(activate('b')).rejects.toThrow('someone else')
    await expect(activate('a')).rejects.toThrow('someone else')
    expect(v).toEqual(before)
    apply(v, await weave(v, 'b', cast('protection'), dice()))
    apply(v, await activate('b'))
    expect(s.anchors).toEqual([])
    expect(s.effects[0].id).toBe('protection')
    expect(v.r.pc.b.effects).toEqual([])
    expect(unit(v.f, 'a').spent).toBe(action === 'item')
    expect(s.stress).toBe(action === 'item' ? 1 : 0)
  },
)
test('a valid but underpowered Dispel uses the anchor and leaves its target intact', async () => {
  const v = field(false)
  v.r.pc.b = structuredClone(v.r.pc.a)
  apply(
    v,
    await weave(
      v,
      'a',
      cast('dispel', { time: 1, spend: { anchor: 1 }, trigger: 'Gate' }),
      dice([24]),
    ),
  )
  apply(v, await weave(v, 'b', cast('protection', { time: 1, spend: { protect: 1 } }), dice([24])))
  const res = await weave(
    v,
    'a',
    cast('dispel', { target: 'b', counterId: 'protection' }, 'trigger'),
    dice(),
  )
  expect(res.lines.join(' ')).toContain('insufficient')
  apply(v, res)
  expect(v.r.pc.a.anchors).toEqual([])
  expect(v.r.pc.b.effects[0].id).toBe('protection')
})
test('anchored Thaumaturgy requires a known fixed spell by another caster on someone else', async () => {
  const v = field(false),
    s = v.r.pc.a
  v.r.pc.b = structuredClone(s)
  apply(
    v,
    await weave(
      v,
      'a',
      cast('thaumaturgy', { time: 1, spend: { anchor: 1 }, trigger: 'Gate' }),
      dice([24]),
    ),
  )
  const trigger = (target: string, counterId: string) =>
    weave(
      v,
      'a',
      cast('thaumaturgy', { target, counterId, revisions: { protect: 1 } }, 'trigger'),
      dice(),
    )
  await expect(trigger('b', 'protection')).rejects.toThrow('someone else')
  apply(v, await weave(v, 'b', cast('resistance'), dice()))
  await expect(trigger('b', 'resistance')).rejects.toThrow('known fixed spell')
  apply(v, await weave(v, 'b', cast('keenness', { target: 'a', item: 'sword' }), dice()))
  await expect(trigger('a', 'keenness')).rejects.toThrow('known fixed spell')
  apply(v, await weave(v, 'b', cast('protection'), dice()))
  s.enlistment.spells = s.enlistment.spells.filter((x) => x.id !== 'protection')
  await expect(trigger('b', 'protection')).rejects.toThrow('known fixed spell')
  expect(s.anchors).toHaveLength(1)
  s.enlistment.spells = structuredClone(spells)
  apply(v, await trigger('b', 'protection'))
  expect(s.anchors).toHaveLength(0)
})
test.each(['Dying', 'Slain', 'unconscious', 'held'])(
  'a %s helper cannot pay permanent Power',
  async (status) => {
    const v = await anchorField()
    const s = v.r.pc.a,
      helper = (v.r.pc.b = structuredClone(s))
    const payment = { ...cast('blast-fire', { assistants: ['b'] }, 'permanent'), shares: [5, 5] }
    const panel = () =>
      renderToStaticMarkup(
        createElement(Permanence, {
          v: { ...v, self: 'a', gm: true, run: async () => {} },
          index: 0,
          disabled: false,
          send: () => {},
        }),
      )
    expect(panel()).toContain('Friend')
    if (status === 'held') {
      v.r.names.c = 'Other caster'
      v.r.pc.c = structuredClone(s)
      apply(v, await weave(v, 'c', cast('hold', { target: 'b' }), dice()))
    } else if (status === 'unconscious') helper.unconscious = true
    else helper.damage = status === 'Dying' ? 4 : 5
    expect(panel()).not.toContain('Friend')
    const before = structuredClone(v)
    await expect(weave(v, 'a', payment, dice())).rejects.toThrow('contribute Power')
    expect(v).toEqual(before)
  },
)
test('fixed Sense on an amulet follows the wearer and expires on their clock', async () => {
  const v = field(false),
    { a, b } = v.r.pc
  apply(
    v,
    await weave(
      v,
      'a',
      cast('sense', {
        time: 3,
        spend: { anchor: 1, duration: 1 },
        activation: 'item',
        trigger: 'Wear amulet',
      }),
      dice([24]),
    ),
  )
  v.combat = true
  apply(v, await weave(v, 'a', { ...cast('sense', {}, 'item'), target: 'b' }, dice()))
  expect(a).toMatchObject({ stress: 0, anchors: [], effects: [] })
  expect(b).toMatchObject({
    stress: 1,
    effects: [{ id: 'sense', source: 'b', caster: 'Friend', seconds: 5 }],
  })
  expect(unit(v.f, 'a').spent).toBe(false)
  expect(unit(v.f, 'b').spent).toBe(true)
  expect(tick(b, 5).effects).toEqual([])
})
test('an item user can concentrate without learning Sense or changing the maker’s focus', async () => {
  const v = field(false),
    { a, b } = v.r.pc
  apply(
    v,
    await weave(
      v,
      'a',
      cast('sense', { time: 1, spend: { anchor: 1 }, activation: 'item', trigger: 'Wear amulet' }),
      dice([24]),
    ),
  )
  apply(v, await weave(v, 'a', cast('hold', { target: 'x' }), dice()))
  apply(v, await weave(v, 'a', { ...cast('sense', {}, 'item'), target: 'b' }, dice()))
  expect(a.focus.id).toBe('hold')
  expect(b.focus.id).toBe('sense')
  expect(b.effects[0].source).toBe('b')
  expect(spellsOf(b).some((x) => x.id === 'sense')).toBe(false)
  apply(v, await weave(v, 'b', cast('sense', {}, 'stop'), dice()))
  expect(b.focus.id).toBe('')
  expect(b.effects).toEqual([])
  expect(a.focus.id).toBe('hold')
})

// Playtest 3.1 · 0.12.2 audit
test.each([false, true])(
  'battle support ends action-limited defences (extra action %s)',
  async (extra) => {
    const v = field(false)
    apply(v, await weave(v, 'a', cast('blast-fire', {}, 'prepare'), dice([24])))
    apply(v, await weave(v, 'a', cast('protection'), dice()))
    v.r.pc.a.effects[0].boosted = true
    const { f, r } = v
    f.war = war()
    const u = unit(f, 'a')
    u.careful = u.nimble = true
    if (extra) {
      u.spent = true
      f.bonus = 'a'
    }
    const order = {
      kind: 'back' as const,
      id: 'a',
      spell: 'blast-fire',
      description: 'Cover retreat',
    }
    const before = structuredClone(v)
    await expect(battle(f, r, { ...order, description: ' ' }, dice())).rejects.toThrow(/plan/)
    expect(v).toEqual(before)
    const result = await battle(f, r, order, dice())
    expect(v).toEqual(before)
    apply(v, result)
    expect(unit(v.f, 'a')).toMatchObject({ spent: true, careful: false, nimble: false })
    expect(v.f.bonus).toBe('')
    expect(r.pc.a.effects).toMatchObject([{ id: 'protection', boosted: false }])
    expect(r.pc.a.prepared).toEqual([])
  },
)
test.each(['Left leg', 'Right leg', 'Gut', 'Chest'])(
  'a current %s wound prevents siege dodging, a healed one allows it',
  async (injury) => {
    const v = field()
    apply(v, await siege(v.f, v.r, position, dice()))
    const s = v.r.pc.a
    s.damage = 3
    s.injuries = [injury]
    s.battleEdge = true
    const order = { ...position, kind: 'avoid' as const, risk: true }
    expect(impactPlan(v.r, 'a').canAvoid).toBe(false)
    const hit = await siege(v.f, v.r, order, dice())
    expect(hit.lines).toContain('Injury prevents dodging.')
    expect(hit.changes.a.damage).toBe(5)
    expect(hit.changes.a.battleEdge).toBeUndefined()
    s.damage = 2
    expect(impactPlan(v.r, 'a').canAvoid).toBe(true)
    const safe = await siege(v.f, v.r, order, dice([85, 13]))
    expect(safe.outcome).toBe('Avoided')
    expect(safe.changes.a.battleEdge).toBe(false)
  },
)
test('a Maimed arm still allows a siege dodge', async () => {
  const v = field()
  apply(v, await siege(v.f, v.r, position, dice()))
  Object.assign(v.r.pc.a, { damage: 3, injuries: ['Left arm'] })
  expect((await siege(v.f, v.r, { ...position, kind: 'avoid' }, dice([1]))).outcome).toBe('Avoided')
})

const farBlast = { time: 3, ingredient: true, spend: { range: 4 } }
async function preparedBlast() {
  const v = field(false)
  apply(v, await weave(v, 'a', cast('blast-fire', farBlast, 'prepare'), dice([24])))
  v.r.pc.a.battleEdge = true
  return v
}
const releaseBlast = (distance = 150) => cast('blast-fire', { target: 'x', distance }, 'release')
test.each([true, false])(
  'errancy offers both Luck sources and consumes the Company Edge (risk %s)',
  async (risk) => {
    const v = await preparedBlast()
    const s = v.r.pc.a
    s.enlistment.feats.push({ id: 'lucky', name: 'Lucky', effect: '', choices: [] })
    const calls: string[][] = []
    const result = await weave(
      {
        ...v,
        chooseErrancy: async (name, edges) => {
          calls.push([name, ...edges])
          return risk
        },
      },
      'a',
      releaseBlast(),
      risk ? dice([99, 24]) : dice([99]),
    )
    expect(calls).toEqual([['Caster', 'Lucky', 'Company victory']])
    expect(result.lines.join(' ')).toContain('Lucky, Company victory')
    expect(result.outcome).toContain(risk ? 'Cast' : '15.0 yd toward allies')
    apply(v, result)
    expect(s).toMatchObject({ battleEdge: false, prepared: [], stress: 0 })
    expect(v.r.npc.x.damage).toBe(risk ? 1 : 0)
  },
)
test.each([
  [99, 85, false],
  [99, 100, true],
] as const)(
  'errancy uses the kept miss of %i and %i and risks stress once',
  async (a, b, critical) => {
    const v = await preparedBlast()
    const res = await weave(v, 'a', { ...releaseBlast(), risk: true }, dice([a, b]))
    expect(res.outcome).toBe('Miss by 15.0 yd' + (critical ? ' toward allies' : ''))
    expect(res.changes.x).toBeUndefined()
    apply(v, res)
    expect(v.r.pc.a).toMatchObject({ stress: 1, battleEdge: false, prepared: [] })
  },
)
test('range is measured to the target, exactly 100 yards spends no Luck or Company Edge', async () => {
  const v = await preparedBlast()
  v.combat = true
  v.distances['a:x'] = 100
  apply(v, await weave(v, 'a', releaseBlast(150), dice()))
  expect(v.r.pc.a.battleEdge).toBe(true)
  expect(v.r.npc.x.damage).toBe(1)
})
test('the next-test Edge used on Power cannot improve errancy a second time', async () => {
  const v = field(false)
  v.r.pc.a.battleEdge = true
  const m = cast('blast-fire', { ...farBlast, target: 'x', distance: 150, mode: 'normal' })
  const res = await weave(v, 'a', { ...m, risk: true }, dice([24], [85]))
  expect(res.outcome).toBe('Miss by 15.0 yd')
  expect(res.changes.a.battleEdge).toBe(false)
  expect(res.lines.filter((line) => line.includes('Company victory'))).toHaveLength(1)
})
test('a broken caster cannot risk stress if the preparation gives no relief', async () => {
  const v = await preparedBlast()
  v.r.pc.a.stress = 4
  v.r.pc.a.prepared[0].absorbed = true
  const res = await weave(v, 'a', { ...releaseBlast(), risk: true }, dice([85]))
  expect(res.outcome).toBe('Miss by 15.0 yd')
  apply(v, res)
  expect(v.r.pc.a).toMatchObject({ stress: 4, battleEdge: false })
})
test('an item uses its wielder’s Luck and an anchor can still fire after its maker dies', async () => {
  const v = field(false)
  apply(
    v,
    await weave(
      v,
      'a',
      cast('blast-fire', {
        time: 4,
        ingredient: true,
        spend: { range: 4, anchor: 1 },
        trigger: 'Touch',
      }),
      dice([24]),
    ),
  )
  const { a, b } = v.r.pc
  a.damage = 5
  b.battleEdge = true
  const effect = { target: 'x', distance: 150 }
  const triggered = await weave(v, 'a', cast('blast-fire', effect, 'trigger'), dice([23]))
  expect(triggered.changes.x.damage).toBe(1)
  a.anchors[0].activation = 'item'
  const used = await weave(
    v,
    'a',
    { ...cast('blast-fire', effect, 'item'), target: 'b', risk: true },
    dice([89, 13]),
  )
  apply(v, used)
  expect(b).toMatchObject({ stress: 1, battleEdge: false })
  expect(a.anchors).toEqual([])
  expect(v.r.npc.x.damage).toBe(1)
})

// Playtest 3.1 · 0.13.0. These examples do not depend on a named scene.
const stubborn = { id: 'stubborn', name: 'Stubborn', effect: '', choices: [] }
test('T1 · maintaining the same Protection renews one step, while attacks end it', async () => {
  const v = field(false),
    { a } = v.r.pc
  apply(v, await weave(v, 'a', cast('protection'), dice()))
  apply(v, await weave(v, 'a', cast('protection', {}, 'focus'), dice()))
  v.combat = true
  for (let i = 0; i < 2; i++) {
    apply(v, await weave(v, 'a', cast('protection', {}, 'sustain'), dice()))
    expect(unit(v.f, 'a').spent).toBe(true)
    expect(a.focus.id).toBe('protection')
    expect(incoming(a, 2, true).after).toBe(0)
    expect(incoming(a, 3, true).after).toBe(1)
    for (const u of v.f.units) u.spent = true
    apply(v, advance(v.f, v.r))
  }
  const attack = await weave(v, 'a', cast('blast-fire', { target: 'x' }), dice())
  apply(v, attack)
  expect(a.focus.id).toBe('')
  expect(a.effects).toEqual([])
})
test('T1 · a boost to fixed Protection keeps its timer and ends unrelated focus', async () => {
  const v = field(false),
    { a } = v.r.pc
  apply(v, await weave(v, 'a', cast('protection'), dice()))
  apply(v, await weave(v, 'a', cast('sense'), dice()))
  v.combat = true
  apply(v, await weave(v, 'a', cast('protection', {}, 'sustain'), dice()))
  expect(a.focus.id).toBe('')
  expect(a.effects).toMatchObject([{ id: 'protection', boosted: true, seconds: 5 }])
})
test.each([0, 1])(
  'T2 · support starting from %i stress determines Power retry eligibility',
  async (stress) => {
    const v = field(),
      { a } = v.r.pc
    v.f.war = war()
    a.stress = stress
    a.enlistment.feats.push(stubborn)
    a.prepared = [{ id: 'blast-fire', details: '', focused: false }]
    const order = {
      kind: 'back' as const,
      id: 'a',
      spell: 'blast-fire',
      description: 'Cover retreat',
    }
    apply(v, await battle(v.f, v.r, order, dice()))
    expect(a.stress).toBe(stress + 1)
    expect(a.prepared).toEqual([])
    expect(v.r.npc.x.damage).toBe(0)
    expect(unit(v.f, 'a').spent).toBe(true)
    v.f.hits = v.f.goal
    let asks = 0
    apply(
      v,
      await battle(v.f, v.r, { kind: 'roll' }, dice([84], [24]), async () => {
        asks++
        return true
      }),
    )
    expect(asks).toBe(1 - stress)
    expect(a.stress).toBe(2)
    expect(a.skills.power.advancement).toBe(true)
    expect(v.f.war?.wins).toBe(1 - stress)
  },
)
test.each([0, 1])(
  'G1 · study with %i stress checks the original cost before offering a retry',
  async (stress) => {
    const v = field(false),
      { a } = v.r.pc
    a.enlistment.feats.push(stubborn)
    a.enlistment.spells = a.enlistment.spells.filter((x) => x.id !== 'protection')
    a.stress = stress
    let asks = 0
    const result = await weave(
      v,
      'a',
      { ...cast('protection', {}, 'study'), value: 'Tutor' },
      dice([84], [24]),
      undefined,
      false,
      async (first, who) => {
        expect(first).toEqual([84])
        expect(who).toBe('a')
        asks++
        return true
      },
    )
    expect(asks).toBe(1 - stress)
    expect(result.changes.a.stress).toBe(2)
    expect(result.outcome).toBe('1 month · ' + (stress ? 'study again' : 'learned'))
  },
)
test('G1 · an engine retry costs one day, while NPC Luck has no retry', async () => {
  const v = field()
  v.r.pc.a.enlistment.feats.push(stubborn)
  apply(v, await siege(v.f, v.r, position, dice()))
  const order = { ...position, kind: 'fire' as const, fullDay: true, day: 1, affected: 'a' }
  apply(v, await siege(v.f, v.r, order, dice([84], [24]), async () => true))
  expect(v.f.site?.day).toBe(1)
  expect(v.r.pc.a.stress).toBe(1)
  expect(v.f.site?.broken).toBe(false)
  await expect(siege(v.f, v.r, order, dice())).rejects.toThrow('already')
  await siege(v.f, v.r, { ...order, crew: 'enemy', day: 2 }, dice([84]), async () => {
    throw Error('Luck must not retry')
  })
})
test('G2 · only the caster can convert an independently enchanted sword and it crumbles once', async () => {
  const v = field(false),
    { a, b } = v.r.pc
  apply(v, await weave(v, 'a', cast('keenness', { target: 'b', item: 'sword' }), dice()))
  apply(v, await weave(v, 'a', cast('keenness'), dice()))
  expect(a.effects[0].casting).not.toBe(b.effects[0].casting)
  const m = { ...cast('keenness', {}, 'focus'), target: 'b', casting: b.effects[0].casting }
  await expect(weave(v, 'b', m, dice(), undefined, false)).rejects.toThrow('own fixed spell')
  apply(v, await weave(v, 'a', m, dice(), undefined, false))
  expect(count(b, 'sword')).toBe(1)
  expect(a.effects[0].seconds).toBe(5)
  expect(b.effects[0].duration).toBe('Concentration')
  apply(v, await weave(v, 'a', cast('keenness', {}, 'stop'), dice()))
  expect(count(b, 'sword')).toBe(0)
  expect(b.effects).toEqual([])
  expect(a.effects[0].seconds).toBe(5)
  await expect(weave(v, 'a', m, dice())).rejects.toThrow('fixed spell')
})
test('G2 · multi-target conversion follows the casting, legacy recipients require a GM choice', async () => {
  for (const legacy of [false, true]) {
    const v = field(false),
      { a, b } = v.r.pc
    apply(v, await weave(v, 'a', cast('light-talent', { target: 'b', targets: ['x'] }), dice()))
    const rows = [b.effects[0], v.r.npc.x.effects![0]]
    expect(rows[0].casting).toBe(rows[1].casting)
    const m = { ...cast('light-talent', {}, 'focus'), target: 'b' }
    if (legacy) {
      for (const e of rows) delete e.casting
      await expect(weave(v, 'a', m, dice(), undefined, false)).rejects.toThrow('GM')
    }
    apply(v, await weave(v, 'a', { ...m, legacyTargets: ['b', 'x'] }, dice(), undefined, legacy))
    expect(a.focus.id).toBe('light-talent')
    expect(b.effects[0].seconds).toBe(0)
    expect(v.r.npc.x.effects![0].seconds).toBe(0)
    apply(v, await weave(v, 'a', cast('', {}, 'stop'), dice()))
    expect([b.effects, v.r.npc.x.effects]).toEqual([[], []])
  }
})
test('G3 · a covered source protects someone without a marker and consumes no test resources', async () => {
  const v = field(false),
    { a, b } = v.r.pc
  apply(v, await weave(v, 'a', cast('dampening-fire', { target: 'a' }), dice()))
  b.battleEdge = true
  const party = careParty(v),
    book = newBook()
  const m = {
    ...initialAttempt,
    skill: 'agility' as const,
    hazard: 'oil',
    pc: 'b',
    participants: ['b'],
    sourceArea: a.effects[0].casting,
  }
  expect(b.effects).toEqual([])
  expect(attempt(book, party, m, []).patch).toEqual({})
  expect(() => attempt(book, party, m, [84])).toThrow('no roll')
  expect(() => planAttempt(book, party, { ...m, sourceArea: undefined })).toThrow('source')
  expect(planAttempt(book, party, { ...m, sourceArea: 'outside' }).covered).toBe(false)
  expect(() => planAttempt(book, party, { ...m, hazard: 'freezing', skill: 'strength' })).toThrow(
    'source',
  )
  apply(v, await weave(v, 'a', cast('', {}, 'stop'), dice()))
  expect(() => planAttempt(book, party, m)).toThrow('source')
  expect(planAttempt(book, party, { ...m, sourceArea: undefined }).covered).toBe(false)
})
test('G5 · finish all conditional anchors before ordinary actions, including deliberate use', async () => {
  const v = await anchorField(),
    { a, b } = v.r.pc
  const x = a.anchors[0]
  x.permanent = true
  a.anchors.push({ ...x, condition: 'Another gate' }, { ...x, activation: 'item' })
  v.combat = true
  const item = { ...cast(x.id, { target: 'x' }, 'item'), target: 'b', index: 2 }
  const unmet = cast(x.id, {}, 'skipTrigger')
  expect(pendingAnchors(v.f, v.r)).toHaveLength(2)
  apply(v, await weave(v, 'a', unmet, dice()))
  for (const m of [item, cast('sense')])
    await expect(weave(v, 'a', m, dice())).rejects.toThrow('before anyone acts')
  expect(() => resolve(v.f, v.r, quickBlast, [24])).toThrow('permanent anchors')
  expect(() => advance(v.f, v.r)).toThrow('permanent anchors')
  apply(v, await weave(v, 'a', { ...unmet, index: 1 }, dice()))
  expect(pendingAnchors(v.f, v.r)).toHaveLength(0)
  await expect(weave(v, 'a', { ...item, index: 0 }, dice())).rejects.toThrow('activation')
  b.stress = 2
  await expect(weave(v, 'a', item, dice())).rejects.toThrow('stress')
  b.stress = 0
  apply(v, await weave(v, 'a', item, dice()))
  expect(b.stress).toBe(1)
  expect(unit(v.f, 'b').spent).toBe(true)
  expect(unit(v.f, 'a').anchorReviews).toHaveLength(2)
  expect(a.anchors).toHaveLength(3)
})
test('G5 · an older permanent anchor must be classified explicitly by a GM', async () => {
  const v = await anchorField(),
    x = v.r.pc.a.anchors[0]
  x.permanent = true
  delete x.activation
  v.combat = true
  const classify = { ...cast(x.id, {}, 'classify'), value: 'item' }
  await expect(weave(v, 'a', classify, dice(), undefined, false)).rejects.toThrow('GM')
  apply(v, await weave(v, 'a', classify, dice()))
  expect(pendingAnchors(v.f, v.r)).toEqual([])
  await expect(weave(v, 'a', classify, dice())).rejects.toThrow('unclassified')
})

// Playtest 3.1 · 0.13.1
test.each([
  [3, 1, 4, ''],
  [3, 2, 3, ''],
  [4, 1, 5, 'hour'],
  [4, 2, 4, ''],
] as const)(
  'B1 · guilt from %i with %i free boxes absorbs two points before the ceiling',
  async (stress, magnitude, end, recovery) => {
    const v = field(false)
    const { a } = v.r.pc
    Object.assign(a, { stress, magnitude, guilt: true, focus: { id: 'sense', details: '' } })
    apply(v, await weave(v, 'a', cast('', {}, 'guilt'), dice([84, 84])))
    expect(a).toMatchObject({ stress: end, resilience: magnitude, recovery, guilt: false })
    expect(a.focus.id).toBe(recovery ? '' : 'sense')
  },
)
test('B1 · a cleared box stops Lost without cancelling extreme Terror or charging twice', () => {
  const v = field(false)
  const { a } = v.r.pc
  Object.assign(a, { stress: 4, magnitude: 1, resilience: 1, days: 0 })
  Object.assign(a, nextDay(a, 3))
  const terror = { ...initialField, kind: 'trauma' as const, trauma: 'Terror' as const }
  const result = fieldResult(careParty(v), 'a', terror, [99, 99])
  Object.assign(a, settle(v.r, result.changes).a)
  expect(a).toMatchObject({ stress: 4, resilience: 1, recovery: '', trauma: '', panic: true })
  expect(result.notes.join(' ')).not.toContain('Lost')
  expect(fieldResult(careParty(v), 'a', terror, [84, 84]).changes.a).toMatchObject({
    stress: 5,
    trauma: 'Terror',
    recovery: 'hour',
  })
})
test.each(['power', 'strength'] as const)(
  'B2 · feeding drains %s to zero, ends remote focus once and leaves an anchor',
  async (skill) => {
    const v = field(false)
    const { a, b } = v.r.pc
    apply(
      v,
      await weave(
        v,
        'a',
        cast('blast-fire', {
          time: 1,
          spend: { anchor: 1 },
          activation: 'condition',
          trigger: 'Door opens',
        }),
        dice([24]),
      ),
    )
    apply(v, await weave(v, 'a', cast('blast-cold', {}, 'prepare'), dice([24])))
    apply(v, await weave(v, 'a', cast('keenness', { target: 'b', item: 'sword' }), dice()))
    apply(v, await weave(v, 'a', { ...cast('keenness', {}, 'focus'), target: 'b' }, dice()))
    a.spirit = 'Feeding'
    a.skills[skill].rating = 6
    apply(v, await weave(v, 'a', cast('', {}, 'feed'), dice([1, 1])))
    expect(a.prepared).toHaveLength(1)
    expect(a.focus.id).toBe('keenness')
    apply(v, await weave(v, 'a', cast('', {}, 'feed'), dice([5, 5])))
    expect(a).toMatchObject({ damage: 5, prepared: [], focus: { id: '' } })
    expect(b.effects).toEqual([])
    expect(count(b, 'sword')).toBe(0)
    expect(a.anchors).toHaveLength(1)
    apply(v, await weave(v, 'a', cast('blast-fire', { target: 'x' }, 'trigger'), dice()))
    expect(v.r.npc.x.damage).toBe(1)
  },
)
test.each([{ unconscious: true }, { damage: 4 }, { damage: 5 }])(
  'B3 · %j blocks focus and maintenance but allows expiry and removal',
  async (state) => {
    const v = field(false)
    const { a } = v.r.pc
    apply(v, await weave(v, 'a', cast('protection'), dice()))
    Object.assign(a, state)
    for (const action of ['focus', 'sustain'] as const)
      await expect(weave(v, 'a', cast('protection', {}, action), dice())).rejects.toThrow('Unable')
    const html = renderToStaticMarkup(
      createElement(Arcana, {
        v: { ...v, self: 'a', gm: true, run: async () => {} },
        disabled: false,
        send: () => {},
      }),
    )
    expect(html).not.toMatch(/Convert to focus|Maintain Protection/)
    expect(html).toContain('End spell')
    expect((await weave(v, 'a', cast('protection', {}, 'end'), dice())).changes.a.effects).toEqual(
      [],
    )
    apply(v, await weave(v, 'a', { ...cast('', {}, 'expire'), amount: 5 }, dice()))
    expect(a.effects).toEqual([])
  },
)
test.each([true, false])(
  'B4 · a prohibited wielder cannot consume the item or an action, combat = %s',
  async (combat) => {
    const v = field(false)
    const { a, b } = v.r.pc
    apply(
      v,
      await weave(
        v,
        'a',
        cast('blast-fire', { time: 1, spend: { anchor: 1 }, activation: 'item', trigger: 'Touch' }),
        dice([24]),
      ),
    )
    apply(v, await weave(v, 'a', cast('hold', { target: 'b' }), dice()))
    v.combat = combat
    const use = () =>
      weave(v, 'a', { ...cast('blast-fire', { target: 'x' }, 'item'), target: 'b' }, dice())
    const before = structuredClone(v)
    await expect(use()).rejects.toThrow('Held')
    expect(v).toEqual(before)
    b.effects = []
    b.field = 'dead'
    await expect(use()).rejects.toThrow('dead field')
    expect(a.anchors).toHaveLength(1)
    expect(unit(v.f, 'b').spent).toBe(false)
    b.field = 'ordinary'
    a.field = 'dead'
    apply(v, await use())
    expect(b.stress).toBe(1)
    expect(a.anchors).toHaveLength(0)
    expect(v.r.npc.x.damage).toBe(1)
    expect(unit(v.f, 'b').spent).toBe(combat)
  },
)
test('B5 · a mixed stack requires a choice and the casting follows only the enchanted blade', async () => {
  const v = field(false)
  const { a, b } = v.r.pc
  Object.assign(b, equipStock(b, 'sword', 1, 3))
  const command = cast('keenness', { target: 'b', item: 'sword' })
  apply(v, await weave(v, 'a', command, dice()))
  const original = structuredClone(b.effects[0])
  await expect(weave(v, 'a', command, dice())).rejects.toThrow('already')
  const moveBlade = (enchanted?: boolean) =>
    transaction(newBook(), careParty(v), {
      action: 'handoff',
      pc: 'b',
      target: 'a',
      item: 'sword',
      qty: 1,
      enchanted,
    }).patches
  expect(() => moveBlade()).toThrow('enchanted')
  expect(moveBlade(false).b.effects).toBeUndefined()
  expect(moveBlade(false).a.effects).toBeUndefined()
  expect(count(b, 'sword')).toBe(2)
  const patches = moveBlade(true)
  Object.assign(a, patches.a)
  Object.assign(b, patches.b)
  expect(a.effects).toEqual([original])
  expect(b.effects).toEqual([])
  expect([keen(a, 'sword'), keen(b, 'sword')]).toEqual([1, 0])
  apply(v, await weave(v, 'a', command, dice()))
  expect(() => moveBlade(true)).toThrow('already')
  for (const action of ['sale', 'use', 'lost', 'broken'] as const)
    expect(() =>
      transaction(newBook(), careParty(v), { action, pc: 'b', item: 'sword', qty: 1, amount: 100 }),
    ).toThrow('Keenness')
  apply(
    v,
    await weave(v, 'a', { ...cast('keenness', {}, 'end'), casting: original.casting }, dice()),
  )
  expect([count(a, 'sword'), count(b, 'sword')]).toEqual([1, 1])
  expect([keen(a, 'sword'), keen(b, 'sword')]).toEqual([0, 1])
})
test.each([true, false])(
  'B5 · an enchanted thrown dagger crumbles once, retrieved = %s',
  async (retrieve) => {
    const v = field(false)
    const { b } = v.r.pc
    b.worn = b.shield = false
    Object.assign(b, equipStock(b, 'dagger', 1, 1))
    apply(v, await weave(v, 'a', cast('keenness', { target: 'b', item: 'dagger' }), dice()))
    const toss = { ...move, pc: 'b', foe: 'x', distance: 1, action: 'throw-dagger', edge: false }
    const thrown = resolve(v.f, v.r, toss, [84, 84])
    settle(v.r, thrown.changes)
    apply(v, thrown)
    expect([count(b, 'dagger'), keen(b, 'dagger')]).toEqual([1, 0])
    unit(v.f, 'b').spent = false
    v.f.pending = ''
    const choices = () => options(v.f, v.r, 'b', 'x').map((x) => x.key)
    expect(choices()).toContain('retrieve-dagger')
    expect(choices()).not.toContain('retrieve')
    if (retrieve) {
      apply(v, resolve(v.f, v.r, { ...toss, action: 'retrieve-dagger' }))
      expect([count(b, 'dagger'), keen(b, 'dagger')]).toEqual([2, 1])
      unit(v.f, 'b').spent = false
    }
    Object.assign(b, settle(v.r, { b: tick(b, 5) }).b)
    expect([count(b, 'dagger'), keen(b, 'dagger')]).toEqual([1, 0])
    expect(choices().some((key) => key.startsWith('retrieve'))).toBe(false)
  },
)
test.each([
  [true, false, 3],
  [false, true, 1],
  [true, true, 2],
] as const)(
  'B6 · Riposte with Keenness %s and Careful %s uses one defence',
  async (enchanted, careful, damage) => {
    const v = field(false)
    const { b } = v.r.pc
    v.r.npc.x.profile = 'guard'
    b.worn = b.shield = false
    b.enlistment.feats.push({ name: 'Riposte', id: 'riposte', choices: [], effect: '' })
    if (enchanted)
      apply(v, await weave(v, 'a', cast('keenness', { target: 'b', item: 'sword' }), dice()))
    unit(v.f, 'a').spent = unit(v.f, 'b').spent = true
    unit(v.f, 'b').careful = careful
    const order = {
      ...move,
      pc: 'b',
      foe: 'x',
      distance: 3,
      action: 'riposte-weapon-sword',
      edge: false,
    }
    const result = resolve(v.f, v.r, order, [24])
    expect(result.changes.x.damage).toBe(damage)
    expect(unit(result.fight, 'b').used).toContain('Riposte')
    const miss = resolve(v.f, v.r, order, [84]).changes.b
    expect(miss.stress).toBe(1 + Number(miss.damage === 3 || miss.damage === 4))
  },
)
test('B7 · show the penetrating Stunned hit and the unchanged wound in chat', async () => {
  const v = field()
  const { b } = v.r.pc
  b.damage = 2
  b.treated = true
  b.enlistment.feats.push({ name: 'Toughened', id: 'toughened', choices: [], effect: '' })
  const result = await weave(v, 'a', cast('blast-fire', { target: 'b' }), dice())
  expect(result.lines.join(' ')).toContain('Stunned hit · remains Wounded')
  expect(result.lines.join(' ')).not.toContain('undefined')
  apply(v, result)
  expect(b).toMatchObject({ damage: 2, treated: false })
})
test('B1 · a paid Snag and the failed trauma share the remaining Resilience', () => {
  const v = field(false)
  const { a } = v.r.pc
  Object.assign(a, { stress: 1, magnitude: 1 })
  const test = {
    ...initialField,
    kind: 'trauma' as const,
    trauma: 'Misery' as const,
    adjust: -1,
    pay: true,
  }
  const res = fieldResult(careParty(v), 'a', test, [84])
  expect(res.mode).toBe('pay')
  expect(res.changes.a).toMatchObject({ resilience: 1, stress: 2 })
})
test('B5 · handoff preserves remote concentration until the original caster stops', async () => {
  const v = field(false)
  const { a, b } = v.r.pc
  apply(v, await weave(v, 'a', cast('keenness', { target: 'b', item: 'sword' }), dice()))
  apply(v, await weave(v, 'a', { ...cast('keenness', {}, 'focus'), target: 'b' }, dice()))
  const pass = () =>
    transaction(newBook(), careParty(v), {
      pc: 'b',
      action: 'handoff',
      target: 'a',
      qty: 1,
      item: 'sword',
    })
  a.field = 'dead'
  expect(pass).toThrow('dead field')
  a.field = 'ordinary'
  const { patches } = pass()
  Object.assign(a, patches.a)
  Object.assign(b, patches.b)
  expect(a.effects[0]).toMatchObject({ duration: 'Concentration', source: 'a' })
  apply(v, await weave(v, 'a', cast('keenness', {}, 'stop'), dice()))
  expect(a.effects).toEqual([])
  expect(b.effects).toEqual([])
  expect([count(a, 'sword'), count(b, 'sword')]).toEqual([1, 0])
})
test('B5 · a transferred enchanted bolt is spent once, even on a miss', async () => {
  const v = field(false)
  const { a, b } = v.r.pc
  Object.assign(b, equipStock(b, 'bolts', 1, 0.1))
  apply(v, await weave(v, 'a', cast('keenness', { target: 'b', item: 'bolts' }), dice()))
  const { patches } = transaction(newBook(), careParty(v), {
    pc: 'b',
    action: 'handoff',
    target: 'a',
    qty: 1,
    item: 'bolts',
  })
  Object.assign(a, patches.a)
  Object.assign(b, patches.b)
  expect([count(a, 'bolts'), keen(a, 'bolts')]).toEqual([21, 1])
  const shot = resolve(v.f, v.r, { ...quickBlast, action: 'weapon-crossbow' }, [82, 82])
  settle(v.r, shot.changes)
  apply(v, shot)
  expect([count(a, 'bolts'), keen(a, 'bolts')]).toEqual([20, 0])
  expect([count(b, 'bolts'), keen(b, 'bolts')]).toEqual([0, 0])
})

test.each(['illusion', 'light-talent'])(
  'B8 · Dispel ends one %s casting across its recipients',
  async (id) => {
    const v = field(false),
      { a } = v.r.pc
    const b = (v.r.pc.b = structuredClone(a))
    apply(
      v,
      await weave(
        v,
        'a',
        cast(id, { target: 'b', targets: ['x'], time: 1, spend: { duration: 1 } }),
        dice([24]),
      ),
    )
    const counterId = b.effects[0].casting
    apply(v, await weave(v, 'a', cast(id, { target: 'a' }), dice()))
    const other = a.effects[0].casting
    expect(other).not.toEqual(counterId)
    apply(v, await weave(v, 'b', cast('dispel', { target: 'b', counterId }), dice()))
    expect([b.effects.length, v.r.npc.x.effects?.length]).toEqual([1, 1])
    apply(
      v,
      await weave(
        v,
        'b',
        cast('dispel', { target: 'b', counterId, time: 1, spend: { counter: 1 } }),
        dice([24]),
      ),
    )
    expect([b.effects.length, v.r.npc.x.effects?.length]).toEqual([0, 0])
    expect(a.effects[0].casting).toEqual(other)
  },
)

test('B9 · Keenness costs two options per damage step, including exchanges and removals', async () => {
  const v = field(false),
    a = v.r.pc.a
  v.r.pc.b = structuredClone(a)
  apply(v, await weave(v, 'a', cast('keenness', { item: 'unarmed' }), dice()))
  const counterId = a.effects[0].casting
  const change = (revisions: Record<string, number>, options = 0) =>
    weave(
      v,
      'b',
      cast('thaumaturgy', { target: 'a', counterId, revisions, time: options, spend: { options } }),
      options ? dice([24]) : dice(),
    )
  await expect(change({ keen: 1 })).rejects.toThrow(/costs 2/)
  for (const revisions of [
    { protect: 1 },
    { anchor: 1 },
    { keen: -1 },
    { keen: 0.5 },
    { keen: 16 },
    {},
  ] as Record<string, number>[])
    await expect(change(revisions)).rejects.toThrow(/capacity/)
  expect(keen(a, 'unarmed')).toBe(1)
  apply(v, await change({ keen: 1 }, 1))
  expect(a.effects[0]).toMatchObject({ power: 2, amount: 2, spend: { keen: 1 } })
  expect(a.effects[0].details).toContain('Damage +2')
  await expect(change({ keen: 0 })).rejects.toThrow(/costs 2/)
  a.effects[0].seconds = 3
  apply(v, await change({ keen: 0, duration: 1, mute: 1 }, 1))
  expect(a.effects[0]).toMatchObject({
    amount: 1,
    power: 2,
    duration: '5 rounds',
    seconds: 23,
    muted: true,
  })
  expect(a.effects[0].details).not.toContain('Damage +2')
  apply(v, await change({ mute: 0 }))
  expect(a.effects[0]).toMatchObject({ amount: 1, power: 1, seconds: 23, muted: false })
  a.effects[0].seconds = 18
  apply(v, await change({ duration: 0 }))
  expect(a.effects).toHaveLength(0)
})
test('B9 · prepared Thaumaturgy changes the chosen casting and checks each recipient', async () => {
  const v = field(false),
    a = v.r.pc.a
  const b = (v.r.pc.b = structuredClone(a))
  apply(v, await weave(v, 'a', cast('illusion', { target: 'a', targets: ['x'] }), dice()))
  b.magnitude = 1
  apply(
    v,
    await weave(
      v,
      'b',
      cast('thaumaturgy', { spend: { faster: 1, options: 1 } }, 'prepare'),
      dice([24]),
    ),
  )
  const counterId = a.effects[0].casting
  const release = () =>
    weave(
      v,
      'b',
      cast('thaumaturgy', { target: 'a', counterId, revisions: { detail: 1 } }, 'release'),
      dice(),
    )
  b.effects = [structuredClone(a.effects[0])]
  await expect(release()).rejects.toThrow('someone else')
  b.effects = []
  apply(v, await release())
  for (const recipient of [a, v.r.npc.x])
    expect(recipient.effects?.[0]).toMatchObject({
      casting: counterId,
      spend: { detail: 1 },
      power: 1,
    })
  b.magnitude = 0
  delete a.effects[0].spend
  await expect(
    weave(
      v,
      'b',
      cast('thaumaturgy', { target: 'a', counterId, revisions: { detail: 0 } }),
      dice(),
    ),
  ).rejects.toThrow(/capacity record/)
  apply(
    v,
    await weave(
      v,
      'b',
      cast('thaumaturgy', {
        target: 'a',
        counterId,
        alteration: 'dispel',
        time: 1,
        spend: { options: 1 },
      }),
      dice([24]),
    ),
  )
  expect([a.effects, v.r.npc.x.effects]).toEqual([[], []])
})
test('B10 · one Flash blinds, dazes and fails against three different recipients', async () => {
  const v = field(false),
    a = v.r.pc.a
  const b = (v.r.pc.b = structuredClone(a))
  apply(v, await weave(v, 'b', cast('resistance', { time: 1, spend: { counter: 1 } }), dice([24])))
  const x = v.r.npc.x
  x.effects = [{ ...b.effects[0], amount: 2, power: 2, source: 'x' }]
  x.magicFocus = 'resistance'
  apply(
    v,
    await weave(
      v,
      'a',
      cast('light-talent', { target: 'a', targets: ['b', 'x'], time: 2, spend: { flash: 2 } }),
      dice([24]),
    ),
  )
  expect(a.effects[0]).toMatchObject({ amount: 1, seconds: 5, id: 'light-talent' })
  expect(b.panic).toBe(true)
  expect(b.effects.map((e) => e.id)).toEqual(['resistance'])
  expect(x.effects.map((e) => e.id)).toEqual(['resistance'])
})
test.each(['cast', 'prepare'] as const)(
  'B11 · two secret answers after %s, then the focus ends and stress returns',
  async (action) => {
    const v = field(false),
      a = v.r.pc.a
    if (action === 'prepare') a.magnitude = a.resilience = 1
    const offer: Partial<Choices> =
      action === 'prepare'
        ? { spend: { faster: 1, questions: 1 } }
        : { time: 1, spend: { questions: 1 } }
    apply(v, await weave(v, 'a', cast('necromancy', offer, action), dice([24])))
    if (action === 'prepare') {
      expect(a.questionsLeft).toBe(0)
      apply(v, await weave(v, 'a', cast('necromancy', {}, 'release'), dice()))
    }
    expect(a.questionsLeft).toBe(2)
    v.combat = true
    const answer = (roll: number) => weave(v, 'a', cast('', {}, 'prophecy'), dice([roll]))
    const first = await answer(90)
    expect(first.outcome).toBe('False')
    expect(first.lines.join(' ')).toContain('Secret Power')
    expect(first.fight.last).toContain('Question answered')
    expect(JSON.stringify([first.fight, first.changes])).not.toMatch(/Secret Power|False/)
    apply(v, first)
    expect([a.focus.id, a.stress, a.questionsLeft]).toEqual(['necromancy', 1, 1])
    apply(v, await answer(24))
    expect([a.focus.id, a.stress, a.questionsLeft, a.effects.length]).toEqual(['', 0, 0, 0])
    await expect(answer(24)).rejects.toThrow('Necromancy')
  },
)
test('B11 · a question paid through Resilience never refunds unrelated stress', async () => {
  const v = field(false),
    a = v.r.pc.a
  a.magnitude = 1
  a.stress = 1
  apply(v, await weave(v, 'a', cast('necromancy', { spend: { future: 2 } }), dice([24])))
  expect(a.resilientFocus).toBe(true)
  apply(v, await weave(v, 'a', cast('', {}, 'prophecy'), dice([24])))
  expect([a.focus.id, a.stress, a.resilientFocus, a.questionsLeft]).toEqual(['', 1, false, 0])
})
test('B9 · the sheet previews the full price of a Keenness change', async () => {
  const v = field(false)
  v.r.pc.b = structuredClone(v.r.pc.a)
  apply(v, await weave(v, 'a', cast('keenness', { item: 'unarmed' }), dice()))
  const c = {
    ...basic,
    target: 'a',
    counterId: v.r.pc.a.effects[0].casting,
    revisions: { keen: 1 },
  }
  const html = renderToStaticMarkup(
    createElement(Targeting, {
      v: { ...v, gm: true, self: 'b', run: async () => {} },
      p: plan(v.r.pc.b, 'thaumaturgy', c),
      c,
      disabled: false,
      change: () => {},
    }),
  )
  expect(html).toContain('Change capacities')
  expect(html).toContain('+2 pts')
  expect(html).toContain('costs 2 options')
})
test.each([false, true])(
  'B10 · reduced Flash takes the next combat action, spent=%s',
  async (spent) => {
    const v = field(false)
    const b = (v.r.pc.b = structuredClone(v.r.pc.a))
    apply(
      v,
      await weave(v, 'b', cast('resistance', { time: 1, spend: { counter: 1 } }), dice([24])),
    )
    v.combat = true
    v.distances['a:b'] = v.distances['b:a'] = 1
    unit(v.f, 'b').spent = spent
    apply(
      v,
      await weave(
        v,
        'a',
        cast('light-talent', {
          target: 'a',
          spend: { flash: 2 },
          ingredient: true,
          exertion: true,
        }),
        dice([24]),
      ),
    )
    expect(unit(v.f, 'b')).toMatchObject({ spent: true, skip: spent })
    expect(b.effects.map((e) => e.id)).toEqual(['resistance'])
  },
)
test('B11 · an interrupted older foretelling recovers its purchased count and clears it on ending', async () => {
  const v = field(false),
    a = v.r.pc.a
  apply(
    v,
    await weave(v, 'a', cast('necromancy', { time: 2, spend: { questions: 2 } }), dice([24])),
  )
  a.questionsLeft = 0
  apply(v, await weave(v, 'a', cast('', {}, 'prophecy'), dice([24])))
  expect(a.questionsLeft).toBe(2)
  apply(v, await weave(v, 'a', cast('necromancy', {}, 'stop'), dice()))
  expect([a.questionsLeft, a.stress]).toEqual([0, 0])
})

test.each([2, 3])(
  'T1 · a Toughened soldier at damage %i loses one action but takes no new wound',
  async (damage) => {
    const v = field(false),
      b = v.r.pc.b
    b.enlistment.feats.push(
      ...['Toughened', 'Resilient'].map((name) => ({
        name,
        id: name.toLowerCase(),
        choices: [],
        effect: '',
      })),
    )
    Object.assign(b, {
      worn: false,
      damage,
      treated: true,
      focus: { id: 'sense', details: 'Sight' },
    })
    const hit = incoming(b, 1, true)
    expect(hit.changes).toEqual({ treated: false, actionOwed: true })
    apply(v, await weave(v, 'a', cast('blast-fire', { target: 'b' }), dice()))
    expect(b).toMatchObject({
      damage,
      woundCount: 0,
      actionOwed: true,
      treated: false,
      focus: { id: '' },
    })
    v.f = start(v.r)
    expect(options(v.f, v.r, 'b', 'x').map((o) => o.key)).toEqual(['skip'])
    apply(v, resolve(v.f, v.r, { ...move, action: 'skip', pc: 'b', foe: 'x', distance: 1 }, []))
    expect(b).toMatchObject({ damage, actionOwed: false })
    expect(unit(start(v.r), 'b').skip).toBe(false)
  },
)
test('T1 · a blocked hit preserves treatment, focus and action', async () => {
  const v = field(),
    b = (v.r.pc.b = structuredClone(v.r.pc.a))
  v.combat = false
  apply(v, await weave(v, 'b', cast('protection'), dice()))
  apply(v, await weave(v, 'b', cast('sense'), dice()))
  Object.assign(b, { damage: 2, treated: true })
  v.combat = true
  apply(v, await weave(v, 'a', cast('blast-fire', { target: 'b' }), dice()))
  expect(b).toMatchObject({ damage: 2, treated: true, actionOwed: false, focus: { id: 'sense' } })
  expect(unit(v.f, 'b')).toMatchObject({ spent: false, skip: false })
})
test('G1 · GM background exception is deliberate and recorded', () => {
  const b = field(false).r.pc.b
  const award = { kind: 'Feat' as const, value: 'Sorcerer', detail: '', replace: -1 }
  expect(() => milestone(b, award)).toThrow(/background/)
  expect(milestone(b, { ...award, exception: true }).honours).toContain(
    'Feat · Sorcerer · GM background exception',
  )
  for (const background of ['Priest', 'Shaman', 'Sorcerer']) {
    b.enlistment.background = background
    expect(milestone(b, award).honours).toContain('Feat · Sorcerer')
  }
})
test.each(['Head', 'Illiterate'])(
  'G1 · %s leaves tutor and experimentation open without a book Edge',
  async (problem) => {
    const v = field(false),
      s = v.r.pc.a
    s.enlistment.spells = s.enlistment.spells.filter((x) => x.id !== 'protection')
    if (problem === 'Head') Object.assign(s, { damage: 3, injuries: ['Head'] })
    else s.enlistment.flaws.push({ name: 'Illiterate', id: 'illiterate', choices: [], effect: '' })
    for (const method of ['Grimoire', 'Both'])
      expect(() => learning(s, 'protection', method)).toThrow(/read/)
    expect(learning(s, 'protection', 'Tutor')).toMatchObject({ duration: '1 month', edge: false })
    expect(learning(s, 'protection', 'Experiment')).toMatchObject({
      duration: '1 year',
      edge: false,
    })
    const req = { ...cast('protection', {}, 'study'), value: 'Both', studyException: true }
    await expect(weave(v, 'a', req, dice(), undefined, false)).rejects.toThrow('GM only')
    if (problem === 'Head') s.damage = 2
    else s.enlistment.flaws = []
    expect(learning(s, 'protection', 'Both').edge).toBe(true)
  },
)
test.each([true, false])('G2 · ask the Agility owner before Ignite, pay=%s', async (pay) => {
  const v = field(false),
    b = v.r.pc.b
  b.conditions.Overencumbered = true
  const steps: string[] = []
  const result = await weave(
    {
      ...v,
      responsePay: async (pc, skill) => {
        steps.push(pc + skill)
        return pay
      },
    },
    'a',
    cast('fire-talent', { note: 'Ignite', target: 'b' }),
    async (n) => {
      steps.push('roll' + n)
      return [24, 84].slice(0, n)
    },
  )
  apply(v, result)
  expect(steps).toEqual(['bagility', pay ? 'roll1' : 'roll2'])
  expect([b.damage, b.stress]).toEqual(pay ? [1, 1] : [2, 0])
})
test('G2 · overwhelming Snags, stress limits and a mandatory study cost suppress the offer', async () => {
  for (const state of ['overwhelming', 'distraught', 'study']) {
    const v = field(false),
      b = v.r.pc.b
    b.conditions.Overencumbered = true
    if (state === 'overwhelming') {
      b.conditions.Sick = true
      b.approach = { carry: -1, revision: 1 }
    } else if (state === 'distraught') b.stress = 2
    const ctx = {
      ...v,
      responsePay: async () => {
        throw Error('Unexpected offer')
      },
    }
    if (state === 'study') {
      const a = v.r.pc.a
      a.enlistment.spells = a.enlistment.spells.filter((s) => s.id !== 'protection')
      a.approach = { carry: -1, revision: 1 }
      await weave(ctx, 'a', { ...cast('protection', {}, 'study'), value: 'Tutor' }, dice([24, 84]))
    } else
      await weave(ctx, 'a', cast('fire-talent', { target: 'b', note: 'Ignite' }), dice([24, 84]))
  }
})
test('G3 · moving an ongoing fire preserves the original spell and resolves only new exposure', async () => {
  const v = field(false),
    { a, b } = v.r.pc
  apply(
    v,
    await weave(
      v,
      'a',
      cast('fire-talent', {
        time: 3,
        ingredient: true,
        spend: { duration: 1, area: 1, fire: 1 },
        target: 'b',
        note: 'Shape or extinguish',
      }),
      dice([24]),
    ),
  )
  const focus = JSON.parse(a.fireFocus)
  expect(focus.spend).toMatchObject({ duration: 1, fire: 1, area: 1 })
  expect(a.spent).toEqual(['fire-talent'])
  const sustain = (note: string, extra: Partial<Choices> = {}) =>
    cast('fire-talent', { target: 'b', note, ...extra }, 'sustain')
  await expect(
    weave(v, 'a', sustain('Ignite', { fireLevel: 2, spend: { fire: 2 } }), dice()),
  ).rejects.toThrow(/severity/)
  await expect(weave(v, 'a', sustain('Ignite', { distance: 11 }), dice())).rejects.toThrow(/range/)
  for (const note of ['Extinguish', 'Shape flames and smoke', 'Reduce by one step']) {
    const res = await weave(v, 'a', sustain(note, { target: 'x' }), dice())
    if (note === 'Reduce by one step') expect(res.lines.join()).toContain('Major → Minor')
    apply(v, res)
    expect(b.effects).toEqual([])
    expect(v.r.npc.x.effects?.[0].casting).toBe(focus.casting)
    expect(v.r.npc.x.damage).toBe(0)
  }
  v.combat = true
  v.distances['b:x'] = v.distances['x:b'] = 3
  const reviews: string[] = []
  apply(
    v,
    await weave(
      {
        ...v,
        confirmArea: async (text) => {
          reviews.push(text)
        },
      },
      'a',
      sustain('Ignite', { fireSource: 'Oil lamp' }),
      dice([24]),
    ),
  )
  expect(reviews.join()).toContain('Oil lamp')
  expect([b.damage, a.stress, unit(v.f, 'a').spent]).toEqual([2, 0, true])
  expect(a.spent).toEqual(['fire-talent'])
  expect(JSON.parse(a.fireFocus)).toEqual(focus)
  expect(b.effects[0].casting).toBe(focus.casting)
  await expect(weave(v, 'a', sustain('Ignite'), dice())).rejects.toThrow(/turn/)
  apply(v, await weave(v, 'a', cast('fire-talent', {}, 'stop'), dice()))
  expect(a.fireFocus).toBe('')
  expect(b.effects).toEqual([])
  await expect(weave(v, 'a', sustain('Ignite'), dice())).rejects.toThrow(/concentration/)
})
test('G3 · a GM can direct NPC fire without spending another spell slot', async () => {
  const v = field(false),
    n = v.r.npc.x
  n.slots = ['fire-talent', 'hold', 'resistance', 'vitality']
  const c = {
    target: 'b',
    note: 'Shape or extinguish',
    spend: { duration: 1, exempt: 1 },
    exemptions: { actors: ['b'] },
  }
  apply(v, await weave(v, 'x', { ...cast('fire-talent', c), index: 0 }, dice()))
  expect(n.magicFocus).toBe('fire-talent')
  const next = cast(
    'fire-talent',
    { target: 'b', targets: ['a'], note: 'Ignite', fireLevel: 0, exemptions: { actors: ['a'] } },
    'sustain',
  )
  apply(v, await weave(v, 'x', next, dice([24])))
  expect(n.usedSlots).toEqual([0])
  expect(v.r.pc.b.damage).toBe(0)
  expect(v.r.pc.a.damage).toBe(1)
  expect(n.magicFocus).toBe('fire-talent')
})
test('G5 · area exemptions require paid points, exact identities and a named selection', async () => {
  const v = field(false)
  const run = (c: Partial<Choices>) =>
    weave(v, 'a', cast('light-talent', { target: 'b', targets: ['x'], ...c }), dice([24]))
  await expect(run({ exemptions: { actors: ['b'] } })).rejects.toThrow(/positive allocation/)
  await expect(run({ spend: { exempt: 1 }, time: 1 })).rejects.toThrow(/Identify/)
  await expect(
    run({ spend: { exempt: 1 }, time: 1, exemptions: { actors: ['a'] } }),
  ).rejects.toThrow(/current area/)
  const result = await run({
    spend: { exempt: 1 },
    time: 1,
    targets: ['a', 'x'],
    exemptions: { actors: ['b', 'a'], objects: 'Banner' },
  })
  apply(v, result)
  expect([v.r.pc.a.effects.length, v.r.pc.b.effects.length, v.r.npc.x.effects?.length]).toEqual([
    0, 0, 1,
  ])
  expect(result.lines.join()).toContain('Banner')
})
test.each(['prepare', 'anchor'])(
  'G5 · %s keeps exemptions through the change to combat IDs',
  async (kind) => {
    const v = field(false)
    v.r.refs = { a: 'Actor.A', b: 'Actor.B', x: 'Actor.X' }
    const base = { target: 'b', exemptions: { actors: ['Actor.B'] }, ingredient: true }
    const ready =
      kind === 'prepare'
        ? cast('fire-talent', { ...base, note: 'Ignite', spend: { exempt: 1 } }, 'prepare')
        : cast('fire-talent', {
            ...base,
            note: 'Ignite',
            time: 1,
            spend: { exempt: 1, anchor: 1 },
            trigger: 'Gate',
          })
    apply(v, await weave(v, 'a', ready, dice([24])))
    v.combat = true
    const m = cast(
      'fire-talent',
      { target: 'b', exemptions: { actors: ['Actor.X'] } },
      kind === 'prepare' ? 'release' : 'trigger',
    )
    apply(v, await weave(v, 'a', m, dice([84])))
    expect([v.r.pc.b.damage, v.r.npc.x.damage]).toEqual([0, 1])
  },
)
