// Run with node foundry/playtests/rule-checks-0130.mjs from the project root.
// No installed Foundry, world, rulebook PDF or persistent records required.
import { isDeepStrictEqual } from 'node:util'
import { resolve } from 'node:path'
import { runnerImport } from 'vite'
const load = async (path) =>
  (await runnerImport(resolve(path + '.ts'), { configFile: false })).module
const { example } = await load('tests/fixtures')
const { shared } = await load('src/files')
const { spells } = await load('src/rules/spells')
const { newSoldier, incoming, diceCount, sheetPlan, actions, rollOptions, resolveTest } =
  await load('foundry/play')
const { count, milestone } = await load('foundry/service')
const { fieldPlan, fieldResult, initialField, nextDay, advancement } =
  await load('foundry/campaign')
const { start, move, unit, resolve: play } = await load('foundry/skirmish')
const { transaction, total: coins } = await load('foundry/stores')
const { newBook, objective, initialAttempt, attempt } = await load('foundry/field')
const { war, battle, siege, casualties } = await load('foundry/war')
const { basic, plan, interrupt } = await load('foundry/sorcery')
const { arcanaDefaults, ward, keen, enchant } = await load('foundry/arcana')
const { pendingAnchors, requireBoardAttack } = await load('foundry/anchors')
const { weave, settle } = await load('foundry/weave')

let total = 0,
  differences = 0
const findings = new Set()
function check(id, label, expected, actual) {
  const ok = isDeepStrictEqual(expected, actual)
  total++
  if (!ok) {
    differences++
    findings.add(id)
  }
  console.log(
    ok ? 'MATCH' : 'DIFF',
    id,
    label,
    'expected',
    JSON.stringify(expected),
    'observed',
    JSON.stringify(actual),
  )
}
const control = (label, expected, actual) => check('C', label, expected, actual)
// 0.14.0 turns the nine former observations into assertions.
async function permitted(fn, reason) {
  try {
    await fn()
    return true
  } catch (error) {
    if (error instanceof TypeError || !reason.test(error.message)) throw error
    return false
  }
}
const trait = (name) => ({ name, id: name.toLowerCase(), choices: [], effect: '' })
const draw =
  (value = 24) =>
  async (n) =>
    Array(n).fill(value)
function setup(twoCasters = false) {
  const a = newSoldier(shared(example(true)))
  a.enlistment.spells = structuredClone(spells)
  const b = twoCasters ? structuredClone(a) : newSoldier(shared(example()))
  for (const s of [a, b]) {
    s.worn = s.shield = false
    s.prepared = []
    s.stress = 0
  }
  const x = { ...arcanaDefaults(), profile: 'guard', damage: 0, retreated: false, notes: '' }
  const r = { pc: { a, b }, npc: { x }, names: { a: 'Caster', b: 'Companion', x: 'Guard' } }
  const v = { r, f: start(r), combat: false, distances: {} }
  v.f.objective = { rule: 'attacks', result: '', name: 'Hold', detail: '' }
  for (const [k, p] of Object.entries({ a: 0, b: 1, x: 4 }))
    for (const [j, q] of Object.entries({ a: 0, b: 1, x: 4 }))
      v.distances[k + ':' + j] = Math.abs(p - q)
  const party = Object.fromEntries(
    Object.entries(r.pc).map(([id, s]) => [
      id,
      { s, name: r.names[id], combat: false, owned: true },
    ]),
  )
  function apply(changes) {
    for (const [id, patch] of Object.entries(changes)) {
      for (const [path, value] of Object.entries(patch)) {
        const keys = path.split('.'),
          last = keys.pop()
        keys.reduce((obj, k) => obj[k], r.pc[id] ?? r.npc[id])[last] = value
      }
    }
  }
  async function magic(id, choices = {}, action = 'cast', extra = {}, caster = 'a', roll = draw()) {
    const result = await weave(
      v,
      caster,
      { id, action, choices: { ...basic, ...choices }, ...extra },
      roll,
    )
    v.f = result.fight
    apply(result.changes)
    return result
  }
  return { a, b, x, v, r, party, apply, magic }
}

// B1 · Resolve the stress source against Resilience before limiting ordinary stress.
for (const [initial, used, expected] of [
  [2, 0, 3],
  [3, 1, 4],
  [3, 0, 4],
]) {
  const { a, magic } = setup()
  Object.assign(a, { stress: initial, magnitude: 1, resilience: used, guilt: true })
  await magic('', {}, 'guilt', { amount: 0 }, 'a', draw(84))
  check(
    initial === 3 && !used ? 'B1' : 'C',
    'Failed guilt at stress ' + initial + ', boxes used ' + used,
    [expected, 1],
    [a.stress, a.resilience],
  )
}
for (const days of [0, 3]) {
  const { a, party, apply } = setup()
  Object.assign(a, { magnitude: 1, resilience: 1, stress: 4, days: 0 })
  if (days) apply({ a: nextDay(a, days) })
  const order = { ...initialField, kind: 'trauma', trauma: 'Terror' }
  const { mode } = fieldPlan(party, 'a', order)
  apply(fieldResult(party, 'a', order, Array(diceCount(mode)).fill(84)).changes)
  check(
    days ? 'B1' : 'C',
    'Broken, failed Terror after ' + days + ' days',
    days ? [4, 1, ''] : [5, 1, 'hour'],
    [a.stress, a.resilience, a.recovery],
  )
}

// B2 · The same final state must clean up a concentrated spell across sheets.
for (const cause of ['hit', 'feeding']) {
  const { a, b, r, magic, apply } = setup()
  await magic('blast-fire', {}, 'prepare')
  await magic('keenness', { target: 'b', item: 'sword' })
  await magic('keenness', {}, 'focus', { target: 'b' })
  if (cause === 'hit') apply(settle(r, { a: interrupt(a, incoming(a, 5, true).changes) }))
  else {
    await magic('', {}, 'spirit', { value: 'Feeding' })
    a.skills.power.rating = 4
    await magic('', {}, 'feed', {}, 'a', draw(5))
  }
  check(
    cause === 'hit' ? 'C' : 'B2',
    cause + ' [damage, preparations, focus, target effects, swords]',
    [5, 0, '', 0, 0],
    [a.damage, a.prepared.length, a.focus.id, b.effects.length, count(b, 'sword')],
  )
}

// B3 · An existing fixed effect may run down while its maker is unable to act.
for (const state of ['awake', 'unconscious', 'slain']) {
  const { a, magic } = setup()
  await magic('protection')
  if (state === 'unconscious') a.unconscious = true
  if (state === 'slain') a.damage = 5
  const ok = await permitted(
    () => magic('protection', {}, 'focus'),
    /focus|concentrat|incapacitat|unconscious|slain|able|fixed spell/i,
  )
  check(state === 'awake' ? 'C' : 'B3', state + ' converts Protection', state === 'awake', ok)
}
for (const asleep of [false, true]) {
  const { a, magic } = setup()
  await magic('protection')
  a.unconscious = asleep
  await permitted(() => magic('protection', {}, 'sustain'), /action|incapacitat|unconscious|able/i)
  check(asleep ? 'B3' : 'C', 'Maintain while unconscious = ' + asleep, asleep ? 1 : 2, ward(a))
}

// B4 · The user can be a non-sorcerer. Check restrictions on the user, not the maker.
for (const combat of [false, true])
  for (const state of ['free', 'held', 'dead field']) {
    const { a, b, x, v, magic } = setup()
    await magic('blast-fire', {
      time: 1,
      spend: { anchor: 1 },
      trigger: 'Use the item',
      activation: 'item',
    })
    if (state === 'held') await magic('hold', { target: 'b' })
    if (state === 'dead field') await magic('', {}, 'field', { value: 'dead' }, 'b')
    v.combat = combat
    const ok = await permitted(
      () => magic('blast-fire', { target: 'x' }, 'item', { target: 'b' }),
      /held|dead field|magic|power|available action|user|unable|cannot act/i,
    )
    const free = state === 'free'
    check(
      free || (combat && state === 'held') ? 'C' : 'B4',
      state + ' item, combat = ' + combat,
      free ? [true, 0, 1, 1, combat] : [false, 1, 0, 0, false],
      [ok, a.anchors.length, b.stress, x.damage, unit(v.f, 'b').spent],
    )
  }

// B5 · Exercise the only sword in the giver's inventory. The recipient already owns one.
for (const transfer of [false, true]) {
  const { a, b, party, magic, apply } = setup()
  await magic('keenness', { target: 'b', item: 'sword' })
  let owner = 'b'
  if (transfer) {
    const moved = await permitted(
      () =>
        apply(
          transaction(newBook(), party, {
            pc: 'b',
            action: 'handoff',
            target: 'a',
            item: 'sword',
            qty: 1,
          }).patches,
        ),
      /enchanted|active spell|keenness/i,
    )
    if (moved) owner = 'a'
    check('B5', 'Only the actual blade receives the bonus after handoff', moved ? [1, 0] : [0, 1], [
      keen(a, 'sword'),
      keen(b, 'sword'),
    ])
  }
  // End the spell wherever the actual record landed. A refused transfer is also safe.
  const actual = b.effects.some((e) => e.id === 'keenness') ? 'b' : 'a'
  await magic('keenness', {}, 'end', { target: actual })
  check(
    transfer ? 'B5' : 'C',
    'After ending Keenness, transfer = ' + transfer + ' (owner ' + owner + ')',
    [1, 0],
    [count(a, 'sword'), count(b, 'sword')],
  )
}
{
  const { b, magic } = setup()
  const cast = () => magic('keenness', { target: 'b', item: 'sword' })
  await cast()
  await permitted(cast, /already|keenness|enchant|weapon/i)
  check(
    'B5',
    'No sword bonus without a surviving sword',
    false,
    !count(b, 'sword') && !!keen(b, 'sword'),
  )
}

// B6 · The GM permits a Melee defence. Use the same hit against an Armoured bodyguard.
for (const riposte of [false, true])
  for (const enchanted of [false, true]) {
    const { b, v, r, magic } = setup()
    b.enlistment.feats.push(trait('Riposte'))
    if (enchanted) await magic('keenness', { target: 'b', item: 'sword' })
    v.combat = true
    if (riposte) unit(v.f, 'a').spent = unit(v.f, 'b').spent = true
    const order = {
      ...move,
      pc: 'b',
      foe: 'x',
      distance: 3,
      edge: false,
      action: riposte ? 'riposte-weapon-sword' : 'weapon-sword',
    }
    const result = play(v.f, r, order, [24])
    check(
      riposte && enchanted ? 'B6' : 'C',
      order.action + ' with Keenness = ' + enchanted,
      enchanted ? 3 : 2,
      result.changes.x.damage,
    )
  }
{
  const { b, v, r, apply } = setup()
  b.enlistment.feats.push(trait('Riposte'))
  // A second foe is still free to attack after the Careful Attack.
  r.npc.y = structuredClone(r.npc.x)
  r.names.y = 'Second guard'
  v.f = start(r)
  unit(v.f, 'a').spent = true
  unit(v.f, 'x').spent = true
  const order = {
    ...move,
    pc: 'b',
    foe: 'x',
    distance: 3,
    edge: false,
    action: 'weapon-sword',
    stance: 'careful',
  }
  const first = play(v.f, r, order, [84])
  apply(first.changes)
  const reply = play(
    first.fight,
    r,
    { ...order, foe: 'y', action: 'riposte-weapon-sword', stance: 'ordinary' },
    [24],
  )
  check('B6', 'Riposte while Careful Attack still reduces damage', 1, reply.changes.y.damage)
}

// B7 · A non-escalating hit is still a hit. The outcome must identify the unchanged state.
{
  const { b, magic, v } = setup()
  b.damage = 2
  b.treated = true
  b.enlistment.feats.push(trait('Toughened'))
  v.combat = true
  const result = await magic('blast-fire', { target: 'b' })
  control('Toughened preserves Wounded and clears Treated', [2, false], [b.damage, b.treated])
  check(
    'B7',
    'Spell report has a defined damage result',
    false,
    result.lines.some((x) => x.includes('undefined')),
  )
  check('T1', 'Ready action spent after non-escalating Stunned hit', true, unit(v.f, 'b').spent)
}

// B8 · Dispel selects a single casting, here with two recipients.
for (const id of ['dampening-fire', 'light-talent', 'illusion']) {
  const { a, b, x, magic } = setup(true)
  await magic(id, { target: 'b', targets: ['x'] })
  const ref = b.effects[0].casting
  control(id + ' is one casting on both recipients', true, !!ref && x.effects[0].casting === ref)
  await magic('dispel', { target: 'b', counterId: ref }, 'cast', {}, 'b')
  check(
    id === 'dampening-fire' ? 'C' : 'B8',
    'Dispel ' + id + ' [remaining effects, focus]',
    [0, ''],
    [b.effects.length + x.effects.length, a.focus.id],
  )
}

// B9 · +1 additional damage step costs two points, even on an existing weapon spell.
{
  const { a, magic } = setup(true)
  await magic('keenness', { target: 'a', item: 'unarmed' })
  control(
    'Keenness price for the first extra step',
    2,
    plan(a, 'keenness').fields.keen.options[1].cost,
  )
  await permitted(
    () =>
      magic(
        'thaumaturgy',
        { target: 'a', counterId: enchant(a, 'keenness').casting, revisions: { keen: 1 } },
        'cast',
        {},
        'b',
      ),
    /choose|point|augmentation|cost/i,
  )
  check('B9', 'One extra augmentation cannot buy a full extra Keenness step', 1, keen(a, 'unarmed'))
}

// B10 · Spend every point on Flash. There is no mixed-cost decision in this case.
for (const resistance of [0, 1, 2]) {
  const { b, magic } = setup(true)
  await magic('resistance', { time: resistance, spend: { counter: resistance } }, 'cast', {}, 'b')
  await magic('light-talent', { time: 2, spend: { flash: 2 }, target: 'b' })
  check(
    resistance === 1 ? 'B10' : 'C',
    'Two-point Flash vs Resistance ' + resistance + ' [lose next action, blind rounds]',
    [
      [false, 1],
      [true, 0],
      [false, 0],
    ][resistance],
    [b.panic, enchant(b, 'light-talent')?.amount ?? 0],
  )
}

// B11 · A resolved yes/no answer is distinct from silence. No result is sent to players.
for (const questions of [0, 1]) {
  const { a, magic } = setup()
  await magic('necromancy', { time: questions, spend: { questions } })
  const ask = () => magic('necromancy', {}, 'prophecy', {}, 'a', draw(24))
  for (let i = 0; i <= questions; i++) {
    await ask()
    if (i < questions) control('Second paid question still available', 'necromancy', a.focus.id)
  }
  const status = [a.focus.id, a.stress]
  const extra = await permitted(ask, /necromancy|question|answer/i)
  check(
    'B11',
    'After ' + (1 + questions) + ' answers [focus, stress, another answer allowed]',
    ['', 0, false],
    [...status, extra],
  )
}

// Controls and unscored observations from outside the failing examples.
{
  const { b, party } = setup()
  const run = (die, benefit) =>
    attempt(
      objective(newBook(), 'Travel', 4),
      party,
      { ...initialAttempt, participants: ['b'], pc: 'b', skill: 'agility' },
      [die],
      undefined,
      benefit,
    ).book.objective.progress
  control(
    'Field objective, ordinary success then failure on fresh tracks',
    [1, 0],
    [run(24), run(84)],
  )
  check(
    'T2',
    'Field progress for double, half time or narrative',
    [2, 1, 1],
    ['double', 'quick', 'story'].map((kind) => run(1, { kind })),
  )
  control(
    'Only overwhelming advantage makes the second die free',
    [['snag'], ['snag', 'pay'], ['normal'], ['edge', 'normal'], ['free']],
    [-3, -2, 0, 2, 3].map((net) => rollOptions(b, net)),
  )
  b.stress = 2
  control(
    'Distraught may risk, cannot pay',
    [['edge', 'normal'], ['snag']],
    [rollOptions(b, 1), rollOptions(b, -1)],
  )
}
{
  const { b, party, apply } = setup()
  b.damage = 3
  b.injuries = ['Chest']
  b.restReady = true
  apply(fieldResult(party, 'b', { ...initialField, kind: 'rest' }, [24]).changes)
  control(
    'Three days and successful recovery retire chest limits',
    [2, 0, false],
    [b.damage, b.injuries.length, b.restReady],
  )
  b.infection = true
  b.late = true
  apply(fieldResult(party, 'a', { ...initialField, kind: 'aid', target: 'b' }, [24]).changes)
  control(
    'Late first aid leaves infection and blocks a repeat',
    [true, true],
    [b.infection, b.treated],
  )
  control('Infection progresses to Sick', true, nextDay(b)['conditions.Sick'])
}
for (const [hazard, die, expected] of [
  ['fall10', 1, 0],
  ['fall10', 24, 1],
  ['fall30', 84, 4],
  ['fall40', 1, 3],
  ['oil', 99, 5],
]) {
  const { party } = setup()
  const order = {
    ...initialAttempt,
    pc: 'b',
    participants: ['b'],
    skill: hazard === 'oil' ? 'agility' : 'strength',
    hazard,
  }
  control(
    hazard + ' on ' + die,
    expected,
    attempt(newBook(), party, order, [die]).patch.damage ?? 0,
  )
}
{
  const { r, v, a, magic } = setup()
  await magic('blast-fire', {}, 'prepare')
  v.f.war = war()
  v.combat = true
  const support = await battle(
    v.f,
    r,
    { kind: 'back', id: 'a', spell: 'blast-fire', description: 'Cover the line' },
    draw(),
  )
  control(
    'Agreed contribution [stress, remaining preparations, Power, action used]',
    [2, 0, a.skills.power.rating, true],
    [
      support.changes.a.stress,
      support.changes.a.prepared.length,
      support.fight.war.power,
      unit(support.fight, 'a').spent,
    ],
  )
  control(
    'Final battle casualty rates on 09, 31, 80 and 100',
    [9, 1, 18, 20],
    [9, 31, 80, 100].map((n) => casualties(n).rate),
  )
}
{
  const { v, r } = setup()
  const door = {
    kind: 'build',
    id: 'a',
    name: 'Door',
    material: 0,
    barrier: 0,
    tool: 0,
    crew: 'soldier',
    engine: 0,
    risk: false,
    size: 0,
  }
  const f = (await siege(v.f, r, door, draw())).fight
  for (const quick of [false, true]) {
    const { fight } = await siege(f, r, { ...door, kind: 'break', quick }, draw(1))
    control('Unarmed door critical, half-time = ' + quick, quick ? [1, false] : [2, true], [
      fight.site.successes,
      fight.site.breached,
    ])
  }
}
{
  const { a, b, party } = setup()
  b.skills.lore.rating = 97
  control('Advancement caps at 99', 2, advancement(b, 'lore', 99, [4, 4]).gain)
  const award = (name) => milestone(b, { kind: 'Feat', value: name, detail: '', replace: -1 })
  control(
    'Trick Bag requires casting ability',
    false,
    await permitted(() => award('Trick Bag'), /Initiate|Sorcerer/),
  )
  check(
    'G1',
    'GM can grant Sorcerer to ' + b.enlistment.background,
    false,
    await permitted(() => award('Sorcerer'), /background|priest|shaman|sorcerer/i),
  )
  a.wallet = [100, 0, 0]
  b.wallet = [100, 0, 0]
  const hand = { action: 'tonk', pc: 'a', winners: ['a'], group: ['b'], amount: 10, currency: 0 }
  for (const tonk of [false, true]) {
    const { patches } = transaction(newBook(), party, { ...hand, tonk })
    control('Settle Tonk, all royals = ' + tonk, tonk ? [120, 80] : [110, 90], [
      coins(patches.a.wallet),
      coins(patches.b.wallet),
    ])
  }
}
for (const problem of ['Illiterate', 'Maimed head']) {
  const { a, magic } = setup()
  a.enlistment.spells = a.enlistment.spells.filter((x) => x.id !== 'protection')
  if (problem === 'Illiterate') a.enlistment.flaws.push(trait(problem))
  else Object.assign(a, { damage: 3, injuries: ['Head'] })
  check(
    'G1',
    problem + ' can learn by grimoire alone',
    false,
    await permitted(
      () => magic('protection', {}, 'study', { value: 'Grimoire' }),
      /read|grimoire|head|illiterat/i,
    ),
  )
}
{
  const { b, v, magic } = setup()
  b.conditions.Overencumbered = true
  let prompts = 0,
    rolled = 0
  v.responsePay = async () => {
    prompts++
    return true
  }
  const test = {
    id: 'cast',
    name: 'Ignite',
    detail: '',
    skill: 'agility',
    rating: b.skills.agility.rating,
  }
  const { net } = sheetPlan(b, test)
  control('Overencumbered Agility allows a paid Snag', ['snag', 'pay'], rollOptions(b, net))
  await magic('fire-talent', { target: 'b', note: 'Ignite' }, 'cast', {}, 'a', async (n) => {
    rolled = n
    return [24, 84].slice(0, n)
  })
  check(
    'G2',
    'Ignite [mode prompts, dice, damage, stress]',
    [1, 1, 1, 1],
    [prompts, rolled, b.damage, b.stress],
  )
}
{
  const { v, magic } = setup()
  let calls = 0
  const rolls = async (n, _faces, step) => {
    if (step?.pc === 'b') calls++
    return Array(n).fill(24)
  }
  await magic(
    'fire-talent',
    { target: 'b', note: 'Ignite', time: 2, spend: { duration: 1 } },
    'cast',
    {},
    'a',
    rolls,
  )
  const before = calls
  v.combat = true
  await magic('fire-talent', { target: 'b', note: 'Ignite' }, 'sustain', {}, 'a', rolls)
  check(
    'G3',
    'Fire Talent [initial responses, additional responses on Ignite, spent]',
    [1, 1, true],
    [before, calls - before, unit(v.f, 'a').spent],
  )
}
{
  const { b, v, r, magic } = setup()
  await magic('blast-fire', { time: 1, spend: { anchor: 1 }, trigger: 'Entry' })
  await magic('blast-fire', {}, 'permanent')
  v.combat = true
  const attack = actions(b).attacks.find((x) => x.id === 'weapon-sword')
  control(
    'Board attack while a permanent condition is due',
    false,
    await permitted(
      () => play(v.f, r, { ...move, pc: 'b', foe: 'x', action: attack.id }, [84]),
      /permanent anchors|round start/i,
    ),
  )
  const { test, mode, net } = sheetPlan(b, attack, { combat: true })
  check(
    'G4',
    'Standalone weapon attack blocked with outstanding anchors',
    [1, false],
    [
      pendingAnchors(v.f, r).length,
      await permitted(() => {
        if (test.weapon) requireBoardAttack(v.f, r)
        return resolveTest(b, test, mode, Array(diceCount(mode)).fill(84), net).changes
      }, /permanent anchors/),
    ],
  )
}
{
  const { v, b, a, magic } = setup()
  v.combat = true
  await magic('fire-talent', { target: 'b', note: 'Ignite' })
  control('At one yard both caster and centre take the effect', [1, 1], [a.damage, b.damage])
  const other = setup()
  await other.magic('fire-talent', {
    target: 'b',
    targets: ['a'],
    note: 'Ignite',
    time: 1,
    spend: { exempt: 1 },
    exemptions: { actors: ['a'] },
  })
  check('G5', 'Only the paid exemption escapes the area', [0, 1], [other.a.damage, other.b.damage])
}

console.log({ total, differences, findings: [...findings] })
if (differences) process.exitCode = 1
