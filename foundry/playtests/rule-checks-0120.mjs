// Run from the project root with node foundry/playtests/rule-checks-0120.mjs.
// Offline comparisons. No Foundry world, actor or source PDF is opened.
import { runnerImport } from 'vite'
import { resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
const load = async (name) =>
  (await runnerImport(resolve(name + '.ts'), { configFile: false })).module
const { example } = await load('tests/fixtures')
const { shared } = await load('src/files')
const { spells } = await load('src/rules/spells')
const { newSoldier, diceCount, canRetry, sheetPlan } = await load('foundry/play')
const {
  losesAction,
  options,
  start,
  unit,
  advance,
  resolve: resolveMove,
  move,
} = await load('foundry/skirmish')
const { war, battle, casualties, impact, siege } = await load('foundry/war')
const { newBook, initialAttempt, attempt, planAttempt, hazards } = await load('foundry/field')
const { basic } = await load('foundry/sorcery')
const { weave } = await load('foundry/weave')
const { advancement, firstAid, nextDay } = await load('foundry/campaign')
const { decision, allocate, played } = await load('foundry/session')
const { moneyRoll, transaction, total: coins } = await load('foundry/stores')
const { pendingAnchors } = await load('foundry/anchors')
const { arcanaDefaults } = await load('foundry/arcana')
const draw =
  (die = 24) =>
  async (n) =>
    Array(n).fill(die)
const cast = (id, choices = {}, action = 'cast', props = {}) => ({
  id,
  action,
  choices: { ...basic, ...choices },
  ...props,
})
function setup() {
  const a = newSoldier(shared(example(true))),
    b = newSoldier(shared(example()))
  a.enlistment.spells = structuredClone(spells)
  const x = { ...arcanaDefaults(), profile: 'regular', damage: 0, retreated: false, notes: '' }
  const r = { pc: { a, b }, npc: { x }, names: { a: 'Flint', b: 'Stitch', x: 'Opponent' } }
  for (const s of [a, b]) {
    s.worn = s.shield = false
    s.prepared = []
    s.stress = 0
  }
  const f = start(r)
  f.objective = { rule: 'attacks', result: '', name: 'Hold', detail: '' }
  const distances = {}
  for (const [i, v] of Object.entries({ a: 0, b: 1, x: 4 }))
    for (const [j, w] of Object.entries({ a: 0, b: 1, x: 4 }))
      distances[i + ':' + j] = Math.abs(v - w)
  const v = { f, r, combat: false, distances }
  const party = Object.fromEntries(
    Object.entries(r.pc).map(([id, s]) => [
      id,
      { s, name: r.names[id], combat: false, owned: true },
    ]),
  )
  const apply = (res) => {
    v.f = res.fight
    for (const [id, patch] of Object.entries(res.changes))
      for (const [key, value] of Object.entries(patch)) {
        const path = key.split('.'),
          last = path.pop()
        path.reduce((obj, k) => obj[k], r.pc[id] ?? r.npc[id])[last] = value
      }
    return res
  }
  const magic = async (id, c = {}, action = 'cast', props = {}, caster = 'a', dice = draw()) =>
    apply(await weave(v, caster, cast(id, c, action, props), dice))
  const hazard = (id, h, die = 84, sourceArea) => {
    const order = {
      ...initialAttempt,
      pc: id,
      participants: [id],
      hazard: h,
      sourceArea,
      skill: hazards[h].skill,
      edge: false,
    }
    const book = newBook()
    const { mode, covered } = planAttempt(book, party, order)
    const out = attempt(book, party, order, covered ? [] : Array(diceCount(mode)).fill(die))
    apply({ fight: v.f, changes: { [id]: out.patch } })
    return out
  }
  return { a, b, x, r, v, magic, apply, hazard, party }
}
let total = 0,
  differences = 0
const findings = new Set()
function check(id, label, expected, actual) {
  const ok = isDeepStrictEqual(actual, expected)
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

// Each case starts with fresh soldiers. A matched control is marked C.
// Preserve the difference between a rules rejection and a programming error.
async function outcome(fn, expectedRefusal) {
  try {
    await fn()
    return 'accepted'
  } catch (e) {
    if (e instanceof TypeError) return 'TypeError'
    if (expectedRefusal.test(e.message)) return 'refused'
    throw e
  }
}
const feature = (name) => ({ id: name.toLowerCase(), name, choices: [], effect: '' })
const wall = {
  kind: 'build',
  name: 'Wall',
  id: 'a',
  crew: 'soldier',
  engine: 0,
  tool: 0,
  barrier: 0,
  material: 1,
  risk: false,
  size: 0,
}

// B1. A Stunned combatant owes one action irrespective of turn order.
for (const acted of [false, true]) {
  const { b, v, r, magic, apply } = setup()
  v.combat = true
  unit(v.f, 'b').spent = acted
  await magic('blast-fire', { target: 'b' })
  // A soldier may still have an explicit recovery choice on the current turn.
  if (!acted && !unit(v.f, 'b').spent && options(v.f, r, 'b', 'x').some((x) => x.key === 'skip'))
    apply(resolveMove(v.f, r, { ...move, pc: 'b', foe: 'x', action: 'skip' }))
  const skipped = !acted && unit(v.f, 'b').spent
  unit(v.f, 'x').spent = true
  apply(advance(v.f, r))
  const owes = losesAction(b, unit(v.f, 'b'))
  check(
    acted ? 'C' : 'B1',
    'actions lost to Blast, already acted = ' + acted,
    1,
    Number(skipped) + Number(owes),
  )
  if (!acted && owes)
    console.log(
      '  next choices',
      options(v.f, r, 'b', 'x').map((x) => x.key),
    )
}
// B2. A gut hit leaves the soldier conscious. A head injury is different.
for (const [h, die, damage, awake] of [
  ['fall20', 84, 3, true],
  ['fall30', 84, 4, true],
  ['fall20', 89, 3, false],
]) {
  const { a, magic, hazard } = setup()
  await magic('blast-fire', {}, 'prepare')
  hazard('a', h, die)
  check(
    awake && damage === 4 ? 'B2' : 'C',
    h + ' on ' + die + ' [damage, awake, preparations]',
    [damage, awake, Number(awake)],
    [a.damage, !a.unconscious, a.prepared.length],
  )
}
// B3. Fire Talent must handle inability to defend without breaking the whole cast.
// A third sorcerer maintains Hold so the new cast cannot end it.
for (const state of ['free', 'held', 'unconscious', 'dying']) {
  const { a, b, r, v, magic } = setup()
  if (state === 'held') {
    r.pc.c = structuredClone(a)
    r.names.c = 'Third caster'
    v.f = start(r)
    await magic('hold', { target: 'b' }, 'cast', {}, 'c')
  }
  if (state === 'unconscious') b.unconscious = true
  if (state === 'dying') b.damage = 4
  let draws = 0
  const result = await outcome(
    () =>
      magic('fire-talent', { target: 'b', note: 'Ignite' }, 'cast', {}, 'a', async (n) => {
        draws++
        return Array(n).fill(1)
      }),
    /Unconscious|Dying/,
  )
  check(
    state === 'free' ? 'C' : 'B3',
    'Fire Talent, ' + state + ' [cast, Agility draws]',
    ['accepted', Number(state === 'free')],
    [result, draws],
  )
}
// B4. No control roll here. An exposed, able NPC should get a Luck resolution.
{
  const { magic, x } = setup()
  let calls = 0
  await magic('fire-talent', { target: 'x', note: 'Ignite' }, 'cast', {}, 'a', async (n) => {
    calls++
    return Array(n).fill(85)
  })
  check('B4', 'NPC fire response, number of tests', 1, calls)
  console.log('  NPC damage', x.damage)
}
// B5. Direct and triggered Dispel should check the same live target.
for (const mode of ['direct', 'missing', 'own']) {
  const { magic } = setup()
  if (mode !== 'direct')
    await magic('dispel', { time: 1, spend: { anchor: 1 }, trigger: 'Touch gate' })
  await magic('protection')
  const target = mode === 'missing' ? 'b' : 'a'
  const result = await outcome(
    () =>
      magic('dispel', { target, counterId: 'protection' }, mode === 'direct' ? 'cast' : 'trigger', {
        index: 0,
      }),
    /spell|effect|target/i,
  )
  check(mode === 'direct' ? 'C' : 'B5', mode + ' Dispel validity', 'refused', result)
}
// B6. A surviving anchor is distinct from working on it now.
for (const damage of [0, 4, 5]) {
  const { a, r, magic } = setup()
  r.pc.b = structuredClone(a)
  r.pc.b.damage = damage
  await magic('blast-fire', { time: 1, spend: { anchor: 1 }, trigger: 'Door' })
  const result = await outcome(
    () => magic('blast-fire', { assistants: ['b'] }, 'permanent', { shares: [5, 5] }),
    /power|able|contribut|sorcerer/i,
  )
  check(
    damage ? 'B6' : 'C',
    'shared permanence with contributor damage ' + damage,
    damage ? 'refused' : 'accepted',
    result,
  )
}
// B7. Same maker, same item user. Sense buys a fixed round (p. 57).
for (const id of ['sense', 'protection']) {
  const { a, b, magic } = setup()
  const sense = id === 'sense'
  await magic(id, {
    time: sense ? 3 : 1,
    spend: sense ? { anchor: 1, duration: 1 } : { anchor: 1 },
    trigger: 'Wear amulet',
    activation: 'item',
  })
  await magic(id, {}, 'item', { index: 0, target: 'b' })
  check(
    sense ? 'B7' : 'C',
    id + ' item [maker effects, wearer effects, user stress]',
    [[], [id], 1],
    [a.effects.map((e) => e.id), b.effects.map((e) => e.id), b.stress],
  )
}
// B8. Start with a valid defence carried over from a previous action.
for (const previous of ['neither', 'careful', 'nimble']) {
  const { v, r, magic, apply, a } = setup()
  await magic('blast-fire', {}, 'prepare')
  v.f.war = war()
  v.combat = true
  if (previous === 'nimble') a.enlistment.feats.push(feature('Nimble'))
  if (previous !== 'neither') unit(v.f, 'a')[previous] = true
  unit(v.f, 'b').spent = true
  apply(
    await battle(
      v.f,
      r,
      { kind: 'back', id: 'a', spell: 'blast-fire', description: 'Cover retreat' },
      draw(),
    ),
  )
  const res = await battle(
    v.f,
    r,
    { kind: 'assault', id: 'a', profile: 'guard', dodge: false, risk: false },
    draw(),
  )
  check(
    previous === 'neither' ? 'C' : 'B8',
    'halberd after support, previous ' + previous,
    3,
    res.changes.a.damage,
  )
}
// B9. Treat getting out of the way of a siege shot as dodging (pp. 9, 20).
for (const injury of ['Left arm', 'Left leg', 'Gut', 'Chest']) {
  const { b, v, r, apply } = setup()
  const p = { ...wall, id: 'b' }
  b.damage = 3
  b.injuries = [injury]
  apply(await siege(v.f, r, p, draw()))
  let calls = 0
  await siege(v.f, r, { ...p, kind: 'avoid' }, async (n) => {
    calls++
    return Array(n).fill(13)
  })
  const arm = injury === 'Left arm'
  check(arm ? 'C' : 'B9', injury + ' Agility rolls to dodge impact', Number(arm), calls)
}
// B10. Prepare before gaining the battle Edge so only errancy can spend it.
{
  const { a, magic } = setup()
  a.enlistment.feats.push(feature('Lucky'))
  await magic('blast-fire', { time: 3, ingredient: true, spend: { range: 4 } }, 'prepare')
  a.battleEdge = true
  const plan = sheetPlan(a, { id: 'errancy', name: 'Errancy', skill: 'luck', rating: 50 })
  check(
    'C',
    'normal Luck preview',
    true,
    plan.plus.includes('Lucky') && plan.plus.includes('Company victory'),
  )
  const sizes = []
  await magic(
    'blast-fire',
    { target: 'x', distance: 150 },
    'release',
    { risk: true },
    'a',
    async (n) => {
      sizes.push(n)
      return Array(n).fill(81)
    },
  )
  check(
    'B10',
    '150 yd errancy, accepting Edge [dice, Edge left]',
    [[2], false],
    [sizes, a.battleEdge],
  )
}

// 0.13.0. The adopted interpretations and former observations are scored too.
{
  const { a, v, r, magic, apply } = setup()
  a.enlistment.feats.push(feature('Stubborn'))
  const test = { id: 'siege', skill: 'strength', rating: a.skills.strength.rating }
  check('C', 'Stubborn eligible on failed Strength', true, canRetry(a, test, 'normal', [84]))
  apply(await siege(v.f, r, wall, draw()))
  let rolls = 0
  const hit = await siege(
    v.f,
    r,
    { ...wall, kind: 'break' },
    async (n) => {
      rolls++
      return Array(n).fill(rolls === 1 ? 84 : 24)
    },
    async () => true,
  )
  check(
    'G1',
    'siege Strength [rolls, stress, progress]',
    [2, 1, 1],
    [rolls, hit.changes.a.stress, hit.fight.site.successes],
  )
  a.enlistment.spells = a.enlistment.spells.filter((x) => x.id !== 'protection')
  let tries = 0
  const study = await weave(
    v,
    'a',
    cast('protection', {}, 'study', { value: 'Tutor' }),
    draw(84),
    undefined,
    true,
    async () => {
      tries++
      return true
    },
  )
  check(
    'G1',
    'study [retry prompts, result, stress]',
    [1, '1 month · study again', 2],
    [tries, study.outcome, study.changes.a.stress],
  )
}
{
  const { magic } = setup()
  await magic('keenness', { target: 'b', item: 'sword' })
  for (const who of ['b', 'a']) {
    const converted = await outcome(
      () => magic('keenness', {}, 'focus', { index: 0, target: 'b' }, who),
      /fixed spell/,
    )
    check(
      'G2',
      'Keenness conversion by ' + (who === 'a' ? 'caster' : 'target'),
      who === 'a' ? 'accepted' : 'refused',
      converted,
    )
  }
}
for (const h of ['fire', 'major', 'oil']) {
  const { magic, hazard, b } = setup()
  await magic('dampening-fire', { target: 'b' })
  check(
    'C',
    'Dampening active before ' + h,
    true,
    b.effects.some((e) => e.id === 'dampening-fire'),
  )
  hazard('b', h, 84, b.effects.find((e) => e.id === 'dampening-fire').casting)
  check('G3', 'covered fire source, ' + h, 0, b.damage)
  hazard('b', h, 84, 'outside')
  check('G3', 'outside fire source, ' + h, { fire: 2, major: 3, oil: 4 }[h], b.damage)
}
{
  const { a, v, magic } = setup()
  await magic('protection')
  await magic('protection', {}, 'focus', { index: 0 })
  v.combat = true
  await magic('protection', {}, 'sustain')
  check(
    'T1',
    'Protective focus after Maintain',
    ['protection', true, true],
    [a.focus.id, a.effects[0]?.boosted, unit(v.f, 'a').spent],
  )
}
{
  const { a, v, magic, apply, r } = setup()
  await magic('blast-fire', {}, 'prepare')
  const initial = a.stress
  v.f.war = war()
  v.combat = true
  apply(
    await battle(
      v.f,
      r,
      { kind: 'back', id: 'a', spell: 'blast-fire', description: 'Cover retreat' },
      draw(),
    ),
  )
  check('T2', 'stress before and after battle support', [1, 2], [initial, a.stress])
}

{
  const { magic, v, r } = setup()
  await magic('blast-fire', { time: 1, spend: { anchor: 1 }, trigger: 'Gate opens' })
  await magic('blast-fire', {}, 'permanent')
  v.combat = true
  const due = pendingAnchors(v.f, r).length
  check(
    'G5',
    'ordinary spell before opening review',
    'refused',
    await outcome(() => magic('sense'), /permanent anchors/),
  )
  const result = await magic('blast-fire', { target: 'x', distance: 3 }, 'trigger', { index: 0 })
  check(
    'G5',
    'permanent review [due at start, maker already acted, opening damage]',
    [1, false, 1],
    [due, unit(v.f, 'a').spent, result.changes.x?.damage],
  )
}
{
  const { magic } = setup()
  const requests = []
  await magic(
    'fire-talent',
    { target: 'b', targets: ['x'], note: 'Ignite', fireLuck: { x: { pc: 'a' } } },
    'cast',
    {},
    'a',
    async (n, faces, req) => {
      requests.push(req?.pc)
      return Array(n).fill(24)
    },
  )
  check('G4', 'Agility and NPC Luck assigned separately', ['b', 'a'], requests)
}
// Controls outside the changed sorcery paths.
{
  const { party, a, b } = setup()
  const players = played([], 'local:One', 'a', 'b')
  const initial = decision(newBook(), party, [], {
    kind: 'awards',
    votes: [true, true, false],
    players,
  })
  Object.assign(a, initial.patches.a)
  Object.assign(b, initial.patches.b)
  const m = {
    kind: 'marks',
    number: 1,
    player: 'local:One',
    choices: [{ pc: 'a', skill: 'lore' }, { pc: 'b', skill: 'guile' }, null],
  }
  const res = allocate(initial.book, party, m)
  check(
    'C',
    'two awards after handover',
    [true, true],
    [res.patches.a['skills.lore.advancement'], res.patches.b['skills.guile.advancement']],
  )
  check(
    'C',
    'second claim on the same awards',
    'refused',
    await outcome(() => allocate(res.book, party, m), /already recorded|expired/),
  )
  check('C', 'ordinary advancement failure', 3, advancement(b, 'lore', 84, [3]).gain)
  check('C', 'critical advancement failure', 7, advancement(b, 'lore', 99, [3, 4]).gain)
  a.magnitude = 2
  check('C', 'Magnitude bonus on successful Power roll', 2, advancement(a, 'power', 13, []).gain)
}
{
  const { a, b } = setup()
  b.damage = 4
  b.stress = 2
  b.infection = true
  const patch = firstAid(b, { ok: true, critical: false })
  check(
    'C',
    'Dying, timely first aid',
    [3, false, true, 1],
    [patch.damage, patch.infection, patch.treated, patch.stress],
  )
  a.infection = true
  check('C', 'untreated infection next day', true, nextDay(a)['conditions.Sick'])
}
{
  const { a, b, party, hazard } = setup()
  a.wallet = b.wallet = [100, 0, 0]
  const book = newBook()
  const pay = { pc: 'a', action: 'pay', amount: 3, currency: 1, recruit: true }
  check(
    'C',
    'recruit on 3 sp, starting with 100 cp',
    250,
    coins(transaction(book, party, pay).patches.a.wallet),
  )
  const stake = { pc: 'a', action: 'gamble', amount: 10, currency: 0 }
  for (const [die, value] of [
    [1, 110],
    [13, 105],
    [84, 90],
    [99, 80],
  ]) {
    const dice = moneyRoll(book, party, stake, [die])
    check(
      'C',
      '10 cp stake on ' + die,
      value,
      coins(transaction(book, party, stake, dice).patches.a.wallet),
    )
  }
  const hand = {
    pc: 'a',
    action: 'tonk',
    amount: 10,
    currency: 0,
    winners: ['a'],
    group: ['b'],
    dropped: 'b',
  }
  const result = transaction(book, party, hand).patches
  check(
    'C',
    'losing the drop, two purses',
    [120, 80],
    [coins(result.a.wallet), coins(result.b.wallet)],
  )
  check('C', 'critical forage, days', 5, hazard('a', 'forage', 1).book.finds[0].days)
}
for (const [die, rate] of [
  [3, 3],
  [40, 4],
  [95, 14],
  [100, 20],
])
  check('C', 'Company casualty percentage on ' + die, rate, casualties(die).rate)
for (const [material, level, destroyed] of [
  [0, 1, false],
  [0, 2, true],
  [1, 3, true],
  [2, 4, true],
  [3, 4, false],
])
  check(
    'C',
    'impact ' + level + ' on material ' + material,
    destroyed,
    impact(material, false, level).destroyed,
  )
console.log({ total, differences, findings: [...findings] })
if (differences) process.exitCode = 1
