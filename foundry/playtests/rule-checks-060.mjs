// Observational audit. Runs against source without opening a world or changing the build.
// The expected values are rules outcomes, so a fix turns a difference into a match.
import { runnerImport } from 'vite'
import { resolve as absolutePath } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

const read = async (path) => (await runnerImport(absolutePath(path), { configFile: false })).module
const { example } = await read('tests/fixtures.ts')
const { shared } = await read('src/files.ts')
const { spells } = await read('src/rules/spells.ts')
const { newSoldier, actions, damage, resolveTest, sheetPlan } = await read('foundry/play.ts')
const { arcanaDefaults, sick, tick } = await read('foundry/arcana.ts')
const { start, preview, resolve, move, unit, advance, turn } = await read('foundry/skirmish.ts')
const { settle, weave } = await read('foundry/weave.ts')
const { firstAid, nextDay, advancement, fieldPlan, initialField } =
  await read('foundry/campaign.ts')
const { count, milestone, addFlaw } = await read('foundry/service.ts')
const { basic } = await read('foundry/sorcery.ts')
const { battle, siege, war, pressure } = await read('foundry/war.ts')

const caster = () => {
  const s = newSoldier(shared(example(true)))
  s.enlistment.spells = structuredClone(spells)
  return s
}
function field(combat = true) {
  const r = {
    pc: { a: caster(), b: newSoldier(shared(example())) },
    npc: { x: { profile: 'regular', damage: 0, retreated: false, notes: '', ...arcanaDefaults() } },
    names: { a: 'Caster', b: 'Ally', x: 'Enemy' },
  }
  const f = start(r)
  f.objective = { rule: 'attacks', result: '', name: 'Objective', detail: '' }
  const distances = {}
  const pos = { a: 0, b: 3, x: 4 }
  for (const [k, x] of Object.entries(pos))
    for (const [l, y] of Object.entries(pos)) distances[k + ':' + l] = Math.abs(x - y)
  return { r, f, combat, distances }
}
function dice(...rows) {
  return async (n, faces = 100) => {
    const row = rows.shift()
    if (!row || row.length !== n || row.some((x) => x < 1 || x > faces))
      throw Error('Expected ' + n + 'd' + faces + ', got ' + row)
    return row
  }
}
function patch(v, changes) {
  for (const [id, p] of Object.entries(changes)) {
    for (const [path, value] of Object.entries(p)) {
      const keys = path.split('.')
      const leaf = keys.pop()
      keys.reduce((o, k) => o[k], v.r.pc[id] ?? v.r.npc[id])[leaf] = value
    }
  }
}
function apply(v, res) {
  v.f = res.fight
  patch(v, res.settled ? res.changes : settle(v.r, res.changes))
}
const spell = (id, c = {}, action = 'cast') => ({ action, id, choices: { ...basic, ...c } })
async function use(v, m, ...rolls) {
  apply(v, await weave(v, 'a', m, dice(...rolls)))
}
const board = { ...move, pc: 'a', foe: 'x', distance: 4, action: 'maim', blastId: 'blast-fire' }
const blast = spell('blast-fire', {
  target: 'x',
  ingredient: true,
  exertion: true,
  spend: { damage: 2 },
})
const gate = { kind: 'build', name: 'Gate', material: 0, barrier: 0 }
let total = 0,
  differences = 0
function check(id, label, expected, observed) {
  total++
  const ok = isDeepStrictEqual(expected, observed)
  if (!ok) differences++
  console.log(
    ok ? 'MATCH' : 'DIFF ',
    id,
    label,
    'expected',
    JSON.stringify(expected),
    'observed',
    JSON.stringify(observed),
  )
}
{
  const v = field(),
    b = v.r.pc.b
  Object.assign(b, { damage: 4, dyingFailure: 2 })
  const save = actions(b).specials.find((t) => t.id === 'dying')
  patch(v, { b: resolveTest(b, save, 'normal', [83]).changes })
  check('C1', 'Luck failures', 3, b.dyingFailure)
  v.distances['a:b'] = v.distances['b:a'] = 1
  const aid = { ...board, action: 'aid', patient: 'b', distance: v.distances['a:b'] }
  const available = !preview(v.f, v.r, aid).errors.length
  const after = available ? resolve(v.f, v.r, aid, [23]).changes.b : {}
  check(
    'A1',
    'Can first aid save the soldier after the third failed Luck roll?',
    false,
    after.damage === 3,
  )
}
{
  const v = field(false),
    b = v.r.pc.b
  b.damage = 2
  await use(v, spell('affliction', { target: 'b' }))
  check('C2', 'Affliction counts as Sick', true, sick(b))
  const ordinary = firstAid(
    { ...b, effects: [], conditions: { ...b.conditions, Sick: true } },
    { ok: true, critical: true },
  )
  check(
    'C8',
    'Critical first aid during ordinary sickness',
    'Wounded',
    damage[ordinary.damage ?? b.damage],
  )
  const treated = firstAid(b, { ok: true, critical: true })
  check('A2', 'Critical first aid during Affliction', 'Wounded', damage[treated.damage ?? b.damage])
}
{
  const v = field(false),
    s = v.r.pc.a
  Object.assign(s, { stress: 4, guilt: true })
  await use(v, spell('', {}, 'guilt'), [81, 82])
  check('A3', 'Lost from guilt', [5, 'Misery'], [s.stress, s.trauma])
}
{
  const v = field(false),
    s = v.r.pc.a
  const bow = actions(s).attacks.find((t) => t.weapon?.ammunition)
  const id = bow.weapon.ammunition.id,
    initial = count(s, id)
  await use(v, spell('keenness', { target: 'a', item: id }))
  v.combat = true
  const shot = { ...board, action: bow.id }
  const p = preview(v.f, v.r, shot)
  apply(v, resolve(v.f, v.r, shot, p.mode === 'snag' ? [23, 24] : [23]))
  const fired = count(s, id)
  patch(v, settle(v.r, { a: tick(s, 5) }))
  check(
    'A4',
    'Ammunition used after one shot, then expiry',
    [1, 1],
    [initial - fired, initial - count(s, id)],
  )
}
{
  const v = field(),
    u = field()
  for (const f of [v, u]) {
    f.combat = false
    f.r.npc.x.slots = ['resistance', 'sense']
    const m = spell('resistance', { spend: { counter: 1, other: 2 }, sacrificeSlot: 1 })
    apply(f, await weave(f, 'x', m, dice()))
    f.combat = true
  }
  check(
    'C10',
    'Both opponents have active Resistance 1',
    [1, 1],
    [v, u].map((f) => f.r.npc.x.effects.find((e) => e.id === 'resistance')?.amount),
  )
  await use(v, blast, [25])
  apply(u, resolve(u.f, u.r, board, [25]))
  check(
    'A5',
    'One Resistance vs two points of Blast damage, planner and preset',
    ['Wounded', 'Wounded'],
    [damage[v.r.npc.x.damage], damage[u.r.npc.x.damage]],
  )
}
{
  const v = field()
  apply(v, await siege(v.f, v.r, gate, dice()))
  v.r.pc.a.magnitude = 4
  await use(v, spell('blast-fire', { target: 'x', spend: { damage: 6 } }), [25])
  check(
    'A6',
    'Single creature targeted, unrelated recorded gate destroyed',
    false,
    v.f.site.destroyed,
  )
}
{
  const v = field(false),
    s = v.r.pc.a
  Object.assign(s, { magnitude: 1, resilience: 1, stress: 1 })
  const levels = [s.stress]
  await use(v, spell('resistance', { spend: { faster: 2 } }, 'prepare'), [25])
  levels.push(s.stress)
  await use(v, spell('resistance', {}, 'release'))
  levels.push(s.stress)
  await use(v, spell('resistance', {}, 'stop'))
  check(
    'A7',
    'Ritual stress before preparation, prepared, released, ended',
    [1, 2, 2, 1],
    [...levels, s.stress],
  )
}
{
  const v = field(false),
    s = v.r.pc.a
  await use(
    v,
    spell('blast-fire', {
      target: 'x',
      ingredient: true,
      trigger: 'Door opens',
      spend: { anchor: 1 },
    }),
    [42],
  )
  s.damage = 5
  let result
  try {
    result = nextDay(s).anchors.length
  } catch (e) {
    result = e.message
  }
  const clock = structuredClone(v)
  await use(clock, { ...spell('', {}, 'expire'), amount: 86400 })
  check(
    'A8',
    'One-day anchors left after a posthumous day in Care / Spells',
    [0, 0],
    [result, clock.r.pc.a.anchors.length],
  )
}
{
  const v = field(),
    u = field()
  for (const f of [v, u]) f.r.npc.x.field = 'dead'
  await use(v, blast, [25])
  apply(u, resolve(u.f, u.r, board, [25]))
  check(
    'A9',
    'Blast vs target in dead field, planner and preset',
    [0, 0],
    [v.r.npc.x.damage, u.r.npc.x.damage],
  )
}
{
  const v = field(),
    u = field()
  for (const f of [v, u]) {
    f.r.npc.y = { ...f.r.npc.x, profile: 'watch' }
    f.r.names.y = 'Unsteady ally'
    f.f.units = start(f.r).units
  }
  await use(v, blast, [25])
  apply(u, resolve(u.f, u.r, board, [25]))
  check(
    'A10',
    'Unsteady ally retreats when infantry falls, planner and preset',
    [true, true],
    [v.r.npc.y.retreated, u.r.npc.y.retreated],
  )
}
{
  const v = field(false),
    s = v.r.pc.b
  patch(v, { b: addFlaw(s, 'Weakened') })
  const base = s.skills.strength.rating
  for (let i = 0; i < 30; i++) patch(v, { b: nextDay(s) })
  const gain = advancement(s, 'strength', 95, [3]).gain
  let award
  try {
    award =
      milestone(s, { kind: 'Skill', value: 'strength', replace: -1, detail: '' })[
        'skills.strength.rating'
      ] - s.skills.strength.rating
  } catch {
    award = 0
  }
  check(
    'A11',
    'Weakened, Strength change in 30 days / advancement / milestone',
    [-1, 0, 0],
    [s.skills.strength.rating - base, gain, award],
  )
}
{
  const v = field()
  v.r.pc.b = newSoldier(shared(example(false, { special: 'Shield', shield: 'Ready it' })))
  const s = v.r.pc.b
  Object.assign(s, { shield: true, damage: 3, injuries: ['Left arm'] })
  const m = { ...board, action: 'weapon-sword', pc: 'b', distance: 1 }
  const p = preview(v.f, v.r, m)
  check(
    'A12',
    'Sword plus shield Edge with only one functional arm',
    false,
    p.reasons.some((x) => x.startsWith('Edge') && x.includes('Shield')) && !p.errors.length,
  )
}
{
  const v = field(false),
    s = v.r.pc.a
  await use(v, spell('enervation', { target: 'a', exhaust: true, spend: { range: 1 } }), [25])
  check('A13', 'Exhaustion to cast Enervation on self', true, sick(s))
}
{
  const v = field()
  v.r.npc.x.profile = 'elephant'
  apply(v, await siege(v.f, v.r, gate, dice()))
  let observed
  try {
    const res = await siege(
      v.f,
      v.r,
      { kind: 'avoid', id: 'x', size: 2, affected: 'a' },
      dice([25]),
    )
    observed = damage[res.changes.x?.damage]
  } catch (e) {
    observed = e.message
  }

  let humanAsBeast
  try {
    const res = await siege(v.f, v.r, { kind: 'avoid', id: 'a', size: 2 }, dice([84]))
    humanAsBeast = res.changes.a?.damage === 3
  } catch (e) {
    if (!/target|size|human|beast/i.test(e.message)) throw e
    humanAsBeast = false
  }
  check(
    'A14',
    'Huge beast impact with an elephant NPC and with a human soldier as target',
    ['Maimed', false],
    [observed, humanAsBeast],
  )
}
{
  const v = field()
  v.f.war = war()
  for (const u of v.f.units) u.spent = true
  for (const id of ['a', 'b']) {
    apply(
      v,
      await battle(
        v.f,
        v.r,
        { kind: 'assault', id, dodge: true, profile: 'regular', risk: false },
        dice([25]),
      ),
    )
  }
  check(
    'C3',
    'Front attacks remaining after both defences',
    [0, 0],
    ['a', 'b'].map((id) => pressure(v.f, v.r, id)),
  )
  apply(v, await battle(v.f, v.r, { kind: 'roll' }, dice([25])))
  apply(v, advance(v.f, v.r))
  check(
    'C4',
    'New round, fresh attack due and Company Edge',
    [2, 1, true],
    [v.f.round, pressure(v.f, v.r, 'a'), v.r.pc.a.battleEdge],
  )
}
{
  const v = field(false)
  const s = (v.r.pc.b = newSoldier(shared(example(false, { special: 'Spear' }))))
  await use(v, spell('keenness', { target: 'b', item: 'spear-2h' }))
  for (const u of v.f.units) u.spent = true
  v.combat = true
  let state
  try {
    apply(v, advance(v.f, v.r))
    state = [v.f.round, count(s, 'spear')]
  } catch (e) {
    state = e.message
  }
  check('A15', 'Round and spears carried after Keenness expires on Spear (2H)', [2, 0], state)
}
{
  const v = field(false),
    b = v.r.pc.b
  v.r.pc.a.damage = 2
  const party = Object.fromEntries(
    Object.entries(v.r.pc).map(([k, s]) => [k, { s, name: k, combat: false, owned: true }]),
  )
  const canAid = () => {
    try {
      fieldPlan(party, 'b', { ...initialField, kind: 'aid', target: 'a' })
      return true
    } catch {
      return false
    }
  }
  check('C5', 'Able medic can treat a Wounded ally', true, canAid())
  await use(v, spell('hold', { target: 'b' }))
  check(
    'C6',
    'Hold active',
    true,
    b.effects.some((x) => x.id === 'hold'),
  )
  check('A16', 'Held medic can perform first aid in Care', false, canAid())
}
{
  const v = field()
  v.r.pc.b = newSoldier(shared(example(false, { feat: 46, special: 'Crossbow' })))
  const b = v.r.pc.b
  v.f.war = war()
  b.damage = 4
  v.f.hits = v.f.goal
  const luck = actions(b).specials.find((t) => t.id === 'dying')
  check(
    'C7',
    'Lucky soldier has an Edge on the personal Dying Luck test',
    'edge',
    sheetPlan(b, luck, {}).mode,
  )
  const counts = []
  const draw = async (n) => {
    counts.push(n)
    return [81, 24].slice(0, n)
  }
  apply(v, await battle(v.f, v.r, { kind: 'roll' }, draw))
  check('A17', 'Lucky capture, Company loss, Edge available', [1, 2], counts)
}
{
  const v = field()
  v.f.war = war()
  v.r.npc.x.profile = 'guard'
  for (const id of ['a', 'b']) unit(v.f, id).spent = true
  const m = { kind: 'assault', id: 'a', profile: 'regular', dodge: true, risk: false }
  apply(v, await battle(v.f, v.r, m, dice([25])))
  if (turn(v.f, v.r).phase === 'Enemies') {
    const defense = { ...board, action: 'defend' }
    try {
      apply(v, resolve(v.f, v.r, defense, [25]))
    } catch (e) {
      if (!/already faced/.test(e.message)) throw e
    }
  }
  check(
    'R1',
    'Army and visible enemy share the incoming attack count',
    1,
    unit(v.f, 'a').attacksFaced,
  )
}
{
  const v = field(),
    u = field()
  for (const f of [v, u]) unit(f.f, 'x').side = 'reserve'
  // Centre on the adjacent active actor. A reserve cannot be the centre in 0.6.1.
  await use(
    v,
    spell('blast-fire', { target: 'b', ingredient: true, exertion: true, spend: { area: 1 } }),
    [25],
  )
  check('C9', 'Area Blast excludes reserve from damage', 0, v.r.npc.x.damage)
  try {
    await use(u, blast, [25])
  } catch (e) {
    if (!/reserve|off the field|inactive target/i.test(e.message)) throw e
  }
  check('A18', 'Single-target Blast excludes reserve from damage', 0, u.r.npc.x.damage)
}
console.log({ total, differences })
