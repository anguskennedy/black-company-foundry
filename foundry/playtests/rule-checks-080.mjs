// Compare the source rules with playtest 3.1 without opening or writing any Foundry world.
// This is an observational audit. A fixed case should print MATCH on the next run.
import { runnerImport } from 'vite'
import { resolve as path } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
// Run from the repository root with node foundry/playtests/rule-checks-080.mjs.
const load = async (name) => (await runnerImport(path(name + '.ts'), { configFile: false })).module
const { example } = await load('tests/fixtures')
const { shared } = await load('src/files')
const { newSoldier, diceCount, sheetPlan, actions, snags, testBlock } = await load('foundry/play')
const { approachFor, newBook, initialAttempt, objective, approach, planAttempt, attempt, hazards } =
  await load('foundry/field')
const { initialField, fieldResult, fieldPlan } = await load('foundry/campaign')
const { resolve, preview, move, start, unit, advance, options } = await load('foundry/skirmish')
const { war, battle } = await load('foundry/war')
const { ranks, countAttack, settleRanks } = await load('foundry/ranks')
const { tacticResult } = await load('foundry/tactics')
const { basic, resolveMagic, magicTest } = await load('foundry/sorcery')
const { weave, settle, gifted } = await load('foundry/weave')
const { featsOf, milestone, equipStock } = await load('foundry/service')
function setup(profile = 'guard') {
  // Use the imported examples with only the additional spells needed by these cases.
  const a = newSoldier(shared(example(true))),
    b = newSoldier(shared(example()))
  a.learned = ['shaping', 'force', 'hold'].filter(
    (id) => !a.enlistment.spells.some((x) => x.id === id),
  )
  a.worn = b.worn = false
  a.shield = b.shield = false
  const x = { profile, damage: 0, retreated: false, notes: '', effects: [] }
  const r = {
    refs: { a: 'Actor.flint', b: 'Actor.stitch', x: 'Actor.opponent' },
    names: { a: 'Flint', b: 'Stitch', x: 'Opponent' },
    pc: { a, b },
    npc: { x },
  }
  const f = start(r)
  const party = Object.fromEntries(
    Object.entries(r.pc).map(([k, s]) => [k, { name: r.names[k], s, combat: false, owned: true }]),
  )
  const v = {
    f,
    r,
    combat: false,
    distances: { 'a:a': 0, 'a:b': 1, 'b:a': 1, 'b:b': 0, 'a:x': 3, 'b:x': 3 },
  }
  return { a, b, x, r, f, v, party }
}
const hazard = (pc, h) => ({
  ...initialAttempt,
  pc,
  participants: [pc],
  hazard: h,
  skill: hazards[h].skill,
})
const task = (pc, skill) => ({ ...initialAttempt, pc, participants: [pc], skill })
const attack = { ...move, pc: 'a', foe: 'x', distance: 3, edge: false, action: 'weapon-sword' }
const draw = (n) => async (count) => Array(count).fill(n)
const cast = (id, extra = {}, action = 'cast') => ({ id, action, choices: { ...basic, ...extra } })
const apply = (v, result) => {
  v.f = result.fight
  for (const [id, p] of Object.entries(result.changes)) {
    for (const [k, val] of Object.entries(p)) {
      const rest = k.split('.'),
        last = rest.pop()
      rest.reduce((obj, key) => obj[key], v.r.pc[id] ?? v.r.npc[id])[last] = val
    }
  }
}

let total = 0,
  differences = 0
const findings = new Set()
function check(id, label, expected, actual) {
  const match = isDeepStrictEqual(actual, expected)
  total++
  if (!match) {
    differences++
    findings.add(id)
  }
  console.log(
    match ? 'MATCH' : 'DIFF',
    id,
    label,
    'expected',
    JSON.stringify(expected),
    'observed',
    JSON.stringify(actual),
  )
}
// Only expected rules rejections can count as a denied action.
async function allowed(fn, denial) {
  try {
    const result = await fn()
    if (result.errors?.length) throw Error(result.errors.join(' '))
    return true
  } catch (error) {
    if (!denial.test(error.message)) throw error
    return false
  }
}

{
  const { v, b, party } = setup()
  apply(v, await weave(v, 'a', cast('hold', { target: 'b' }), draw(21)))
  const book = objective(newBook(), 'Command a patrol', 2)
  const can = (m) => allowed(() => planAttempt(book, party, m), /held|magic|restrain/i)
  check(
    'C',
    'Hold is active',
    true,
    b.effects.some((e) => e.id === 'hold'),
  )
  check('C', 'Held soldier may resist poison', true, await can(hazard('b', 'poison')))
  check('C', 'Held soldier may march', false, await can(hazard('b', 'march')))
  check('B1', 'Held soldier may lead a Command objective', false, await can(task('b', 'command')))
  check(
    'B1',
    'Held soldier may take a Command action on the sheet',
    false,
    !testBlock(
      b,
      actions(b).checks.find((t) => t.skill === 'command'),
      'normal',
    ),
  )
  check('B1', 'Held soldier may patrol unfamiliar ground', false, await can(hazard('b', 'patrol')))
  // A single actor patch is not the final state. Reconcile linked effects here.
  // World actor updates have an additional active GM hook in encounter.mjs.
  const fall = attempt(newBook(), party, hazard('a', 'fall10'), [81])
  const changes = settle(v.r, { a: fall.patch })
  apply(v, { fight: v.f, changes })
  check(
    'C',
    'Wound interrupts Hold and frees target',
    ['', true],
    [v.r.pc.a.focus.id, await can(hazard('b', 'march'))],
  )
}
{
  const { a, party, f, r } = setup()
  a.damage = 3
  a.injuries = ['Head']
  const book = objective(newBook(), 'Shoot the rope', 2)
  const skill = actions(a).checks.find((t) => t.skill === 'shooting')
  const head = /head|injury|shoot/i
  check(
    'C',
    'Maimed head permits a crossbow attack',
    false,
    await allowed(() => preview(f, r, { ...attack, action: 'weapon-crossbow' }), head),
  )
  check(
    'B2',
    'Maimed head permits Shooting on a field objective',
    false,
    await allowed(() => planAttempt(book, party, task('a', 'shooting')), head),
  )
  check(
    'B2',
    'Maimed head permits Shooting as a combat task',
    false,
    await allowed(() => preview(f, r, { ...attack, action: 'task', skill: 'shooting' }), head),
  )
  check('B2', 'Maimed head permits the sheet Shooting skill', false, !testBlock(a, skill, 'normal'))
}
{
  const { r, v } = setup()
  apply(v, await weave(v, 'a', cast('blast-fire', {}, 'prepare'), draw(21)))
  const { f } = v
  f.war = war()
  const support = () =>
    battle(
      f,
      r,
      { kind: 'back', id: 'a', spell: 'blast-fire', description: 'Blast the enemy formation' },
      draw(23),
    )
  const denial = /ready|restrain|captiv|captor/i
  check('C', 'Ready caster can aid a major battle', true, await allowed(support, denial))
  unit(f, 'a').heldBy = 'x'
  check(
    'C',
    'Restrained caster has only thrash and pass',
    ['pass', 'thrash'],
    options(f, r, 'a', 'x')
      .map((o) => o.key)
      .sort(),
  )
  check(
    'B3',
    'Restrained caster can still commit the preparation',
    false,
    await allowed(support, denial),
  )
}
{
  const { a, f, r, v } = setup()
  // Flint starts with two copies of Sorcerer. Exercise two GM-approved trades.
  for (const value of ['Lucky', 'Resilient']) {
    const replace = featsOf(a).findIndex((x) => x.name === 'Sorcerer')
    if (replace < 0) throw Error('Check the Flint fixture before repeating the feat trades.')
    Object.assign(a, milestone(a, { kind: 'Feat', value, replace, detail: '' }))
  }
  check('C', 'Still qualified after trading away both Sorcerer feats', false, gifted(a))
  const denial = /sorcerer|initiate|spellcast|blast|action/i
  check(
    'C',
    'Spellbook accepts Blast after trades',
    false,
    await allowed(() => weave(v, 'a', cast('blast-fire', { target: 'x' }), draw(21)), denial),
  )
  const m = { ...attack, action: 'stun', blastId: 'blast-fire' }
  let damage = 0
  await allowed(() => {
    const result = resolve(f, r, m, [])
    damage = result.changes.x?.damage ?? 0
    return result
  }, denial)
  check('B4', 'Damage from combat Blast after trades', 0, damage)
}
{
  const { f, r, x } = setup()
  unit(f, 'a').spent = unit(f, 'b').spent = true
  const enemy = { ...attack, action: 'defend', stance: 'called' }
  const can = (m) => allowed(() => preview(f, r, m), /called shot|Snag/i)
  check('C', 'Unimpaired enemy can call a shot', true, await can(enemy))
  x.exhausted = true
  check('B5', 'Exhausted enemy can call a shot', false, await can(enemy))
  check(
    'C',
    'Explicit Enemy Snag allows called shot',
    false,
    await can({ ...enemy, enemySnag: true }),
  )
}
{
  const { f, r, b, x } = setup('knight')
  Object.assign(b, equipStock(b, 'halberd', 1, 6))
  const hit = resolve(f, r, { ...attack, pc: 'b', action: 'weapon-halberd', hook: true }, [24])
  Object.assign(x, hit.changes.x)
  unit(hit.fight, 'a').spent = true
  const next = advance(hit.fight, r)
  Object.assign(x, next.changes.x)
  const lance = preview(next.fight, r, { ...attack, arm: 1 })
  check('C', 'Hooked knight is still on foot next round', true, unit(next.fight, 'x').unhorsed)
  check(
    'B6',
    'Knight on foot can counter with a mounted Piercing lance',
    false,
    lance.reply && !lance.errors.length && lance.enemyPierce && lance.arm.name === 'Lance',
  )
}
{
  const { v } = setup()
  apply(v, await weave(v, 'a', cast('force', { target: 'a', item: 'bolts' }), draw(23)))
  const shot = (distance) => {
    const p = preview(v.f, v.r, { ...attack, action: 'weapon-crossbow', distance })
    if (p.errors.length) throw Error(p.errors.join(' '))
    return p.net
  }
  check('C', 'Force on a bolt against a target at 9 yd', 1, shot(9))
  check('B7', 'Force on a bolt against a target at 50 yd', 0, shot(50))
}
{
  const { party, a } = setup()
  check('B8', 'Ordinary swimming skill', 'agility', hazards.swim.skill)
  check('C', 'Drowning in a storm skill', 'strength', hazards.drowning.skill)
  const falling = () => planAttempt(newBook(), party, hazard('a', 'fall20')).net
  check('C', 'Ordinary 20 ft fall', 0, falling())
  a.magnitude = 1
  check('B9', 'Magnitude I when resisting fall damage', 1, falling())
  a.damage = 2
  a.restReady = true
  check(
    'C',
    'Magnitude I recovering from a wound',
    1,
    fieldPlan(party, 'a', { ...initialField, kind: 'rest' }).net,
  )
}
{
  const { a, v, party } = setup()
  apply(v, await weave(v, 'a', cast('shaping', { target: 'a' }), draw(21)))
  const craft = actions(a).checks.find((t) => t.skill === 'craft')
  check(
    'C',
    'Shaping on the sheet Craft test for building',
    1,
    sheetPlan(a, craft, { context: ['Shaping'] }).net,
  )
  check(
    'B10',
    'Shaping when building or repairing shelter',
    1,
    planAttempt(newBook(), party, hazard('a', 'shelter')).net,
  )
}
{
  const { a } = setup()
  a.spent = ['blast-fire']
  a.battleEdge = true
  const req = cast('blast-fire', { mode: 'edge' }, 'scrounge')
  const p = magicTest(a, req)
  const result = resolveMagic(a, req, Array(diceCount(p.mode)).fill(24))
  check(
    'B11',
    'Scrounge with Company Edge requested, then consume it',
    ['edge', false],
    [p.mode, result.changes.battleEdge],
  )
}
// T1 and T2 use the proposed readings in the audit. G cases track missing automation.
{
  const { party, b } = setup()
  b.conditions.Sick = true
  b.restReady = true
  const med = (d) =>
    fieldResult(party, 'a', { ...initialField, kind: 'medicine', target: 'b' }, [d]).changes.b
  check(
    'C',
    'Failed natural recovery, damage steps from healthy',
    1,
    fieldResult(party, 'b', { ...initialField, kind: 'recover' }, [83, 83]).changes.b.damage,
  )
  check('T1', 'Failed Lore replacement, damage steps from healthy', 1, med(83).damage)
  check('C', 'Critically failed Medicines, damage steps from healthy', 2, med(99).damage)
}
{
  const { a, v } = setup()
  a.conditions.Exhausted = a.conditions.Sick = true
  a.stress = 4
  check('C', 'Power Snags', 3, snags(a, 'power').length)
  // No external modifiers, helpers or other targets. The first die succeeds and the second fails.
  for (const mode of ['auto', 'normal', 'free']) {
    const req = cast('force', { pressure: true, mode, target: 'a', item: 'bolts' })
    const drawMixed = async (n) => [21, 86].slice(0, n)
    let castSucceeded = false
    await allowed(async () => {
      const result = await weave(v, 'a', req, drawMixed, async () => false, false)
      castSucceeded = !!result.changes.a?.effects?.some((e) => e.id === 'force')
      return result
    }, /mode|Snag|Edge|stress|override/i)
    check(
      mode === 'auto' ? 'C' : 'T2',
      'Player casts Force successfully under three Snags, mode ' + mode,
      false,
      castSucceeded,
    )
  }
}
{
  const { f, r } = setup()
  for (const [kind, pass, fail, critPass, critFail] of [
    ['stealth', 'company', 'checked', 'opposition routed', 'opposition'],
    ['alertness', 'checked', 'opposition', 'company', 'company routed'],
  ]) {
    const opening = (d) => {
      const result = tacticResult(f, r, { kind, pc: 'a', edge: false, pay: false, adjust: 0 }, [d])
      return result.fight.opening
    }
    check('C', kind + ' ordinary success and failure', [pass, fail], [opening(21), opening(83)])
    // This observes the opening flag. Check the GM dialogue if routing gains a separate workflow.
    check(
      'G1',
      kind + ' critical success and failure per p. 12',
      [critPass, critFail],
      [opening(11), opening(99)],
    )
  }
}
{
  const { f } = setup()
  f.ranks = ranks({ allies: 20, foes: 30 })
  countAttack(f, true)
  countAttack(f, false)
  settleRanks(f)
  settleRanks(f)
  check(
    'C',
    'Wider casualties counted once on a tied round',
    { allies: 0, foes: 3 },
    f.ranks.wounded,
  )
}
{
  const { party, b } = setup()
  const book = approach(objective(newBook(), 'Find the trail', 2), 'lore', 'best')
  const result = attempt(book, party, task('a', 'lore'), [21])
  check(
    'C',
    'Best approach passes an Edge to the next field test',
    1,
    planAttempt(result.book, party, hazard('b', 'fall10')).net,
  )

  const lore = actions(b).checks.find((t) => t.skill === 'lore')
  check(
    'G2',
    'Best approach automatically reaches the next Lore test on another sheet',
    1,
    sheetPlan({ ...b, approach: approachFor(result.book) }, lore).net,
  )
}
{
  const { r, b, party } = setup()
  const hit = attempt(newBook(), party, hazard('b', 'fall10'), [81])
  Object.assign(b, hit.patch)
  check('C', 'Fall inflicts Wounded', 2, b.damage)
  // Start a new combat immediately. Only the GM knows whether the action is still owed.
  const fight = start(r)
  check(
    'G3',
    'First combat options after a field wound include a recovery skip',
    true,
    options(fight, r, 'b', 'x').some((o) => o.key === 'skip'),
  )
}
console.log({ total, differences, findings: [...findings] })
if (differences) process.exitCode = 1
