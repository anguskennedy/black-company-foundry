import { expect, test } from 'vitest'
import { example } from './fixtures'
import { shared } from '../src/files'
import {
  newSoldier,
  actions,
  snags,
  incoming,
  physicalLimits,
  sheetPlan,
  type Live,
} from '../foundry/play'
import { strike, type Enemy, type Quality } from '../foundry/enemies'
import { count, equipStock, quantity, loot } from '../foundry/service'
import {
  catalogue,
  catalogueImage,
  equipmentItems,
  missingEquipment,
  protection,
  weaponsFor,
} from '../foundry/equipment'
import { techniques } from '../foundry/traits'
import {
  start,
  turn,
  resolve,
  move,
  unit,
  preview,
  options,
  advance,
  referee,
  type Roster,
} from '../foundry/skirmish'
import { tactics, tacticPlan, tacticResult, type Tactic } from '../foundry/tactics'

const order: Tactic = { kind: 'stealth', pc: 'a', edge: false, pay: false, adjust: 0 }
const chase: Tactic = { ...order, kind: 'pursue', foe: 'x' }
const act = { ...move, pc: 'a', foe: 'x', distance: 2, action: 'weapon-sword', edge: false }
function field(pair = false) {
  const a = newSoldier(shared(example())),
    b = newSoldier(shared(example(true)))
  a.worn = false
  const x: Enemy = { profile: 'guard', damage: 0, retreated: false, notes: '' }
  const r: Roster = { names: { a: 'Stitch', x: 'Guard' }, pc: { a }, npc: { x } }
  if (pair) {
    r.pc.b = b
    r.names.b = 'Flint'
  }
  return { r, f: start(r), a, b, x }
}
function give(s: Live, ...ids: string[]) {
  for (const id of ids) Object.assign(s, equipStock(s, id, 1, 3))
}
function grant(s: Live, name: string) {
  s.seasoned = true
  s.serviceFeats.push({
    id: name.toLowerCase().replaceAll(' ', '-'),
    name,
    choices: [],
    effect: '',
  })
}
test('B9 · Resilient counts Magnitude once when shaking off a stun', () => {
  const { a, f, r } = field()
  grant(a, 'Resilient')
  a.damage = 1
  const resist = { ...act, action: 'resist-stun' }
  const before = preview(f, r, resist)
  a.magnitude = 1
  const after = preview(f, r, resist)
  expect(after.errors).toEqual([])
  expect(after.net).toBe(before.net + 1)
})
test('ambush uses the lowest eligible roll or one substitute risk, once before combat', () => {
  const { f, r, a, b, x } = field(true)
  b.skills.stealth.rating = 30
  a.skills.stealth.rating = 60
  expect(tacticPlan(f, r, order).test.risk).toBe('Substitute roller')
  expect(tacticResult(f, r, order, [87]).changes.a.stress).toBe(1)
  unit(f, 'b').side = 'reserve'
  expect(tacticPlan(f, r, order).test.risk).toBeUndefined()
  x.profile = 'wolf'
  expect(tacticPlan(f, r, order).mode).toBe('snag')
  const result = tacticResult(f, r, order, [12, 87])
  expect(result.fight.opening).toBe('checked')
  expect(() => tacticResult(result.fight, r, order, [1, 1])).toThrow(/before/)
  expect(tactics(resolve(f, r, { ...act, action: 'pass' }).fight, r).groups).toEqual([])
  expect(f.opening).toBe('')
})
test('an ambusher has Edge and extra damage, no return blow or ranged response and no follow-up', () => {
  const { f, r, a, x } = field()
  x.profile = 'regular'
  give(a, 'crossbow', 'bolts', 'longsword')
  grant(a, 'Mayhem')
  const surprise = tacticResult(f, r, order, [24]).fight
  const p = preview(surprise, r, act)
  expect([p.net, p.inflict(false), p.reply]).toEqual([1, 4, false])
  const miss = resolve(surprise, r, act, [83])
  expect(miss.changes.a?.damage).toBeUndefined()
  expect(turn(miss.fight, r).phase).toBe('Round over')
  expect(advance(miss.fight, r).fight.opening).toBe('checked')
  expect(resolve(surprise, r, { ...act, action: 'weapon-crossbow' }, [82]).fight.pending).toBe('')
  const hit = resolve(surprise, r, { ...act, action: 'weapon-longsword' }, [31])
  expect(hit.changes.x.damage).toBe(4)
  expect(hit.fight.bonus).toBe('')
})
test('enemy ambush gives each surprised soldier exactly one defence, with no shield or bonus action', () => {
  const { f, r, a } = field(true)
  a.shield = true
  const failed = tacticResult(f, r, { ...order, kind: 'alertness' }, [83])
  const defend = { ...act, action: 'defend' }
  expect(turn(failed.fight, r).volley).toBe(true)
  expect(preview(failed.fight, r, defend).mode).toBe('snag')
  const first = resolve(failed.fight, r, defend, [11, 11]).fight
  expect(first.bonus).toBe('')
  expect(turn(first, r).pcs).toEqual(['b'])
  expect(() => resolve(first, r, defend, [82, 87])).toThrow()
  const next = resolve(first, r, { ...defend, pc: 'b' }, [82, 87])
  expect(next.changes.b.damage).toBe(4)
  expect(turn(next.fight, r).phase).toBe('Round over')
  expect(tacticResult(f, r, { ...order, kind: 'alertness' }, [13]).fight.opening).toBe('checked')
})
test('restraint replaces attacks, blocks replies, and a resisted NPC thrash maintains the hold', () => {
  const { f, r } = field(true)
  const move = { ...act, action: 'restrain' }
  expect(() => resolve(f, r, { ...move, distance: 15 }, [20])).toThrow(/range/)
  const held = resolve(f, r, move, [24]).fight
  expect(unit(held, 'x').heldBy).toBe('a')
  const friend = preview(held, r, { ...act, pc: 'b' })
  expect(friend.net).toBe(1)
  expect(friend.reply).toBe(false)
  const next = resolve(held, r, { ...act, pc: 'b', action: 'pass' }).fight
  expect(options(next, r, 'a', 'x').map((x) => x.key)).toEqual(['npc-thrash', 'pass'])
  const resist = { ...act, action: 'npc-thrash' }
  expect(unit(resolve(next, r, resist, [86]).fight, 'x').heldBy).toBeUndefined()
  const round = advance(resolve(next, r, resist, [24]).fight, r).fight
  expect(options(round, r, 'a', 'x').map((x) => x.key)).toEqual(['pass', 'release'])
  expect(unit(resolve(round, r, { ...act, action: 'release' }).fight, 'x').heldBy).toBeUndefined()
})
test('an NPC can restrain, a soldier can thrash free, and a hit on the holder ends the hold', () => {
  const { f, r } = field(true)
  unit(f, 'a').spent = unit(f, 'b').spent = true
  const held = resolve(f, r, { ...act, action: 'npc-restrain' }, [84]).fight
  const next = advance(held, r).fight
  expect(options(next, r, 'a', 'x').map((x) => x.key)).toEqual(['thrash', 'pass'])
  expect(() =>
    referee(next, r, { actor: 'a', target: 'x', action: 'retreat', severity: 1, piercing: false }),
  ).toThrow(/restraint/)
  expect(
    unit(resolve(next, r, { ...act, action: 'thrash' }, [24]).fight, 'a').heldBy,
  ).toBeUndefined()
  const help = resolve(next, r, { ...act, pc: 'b' }, [24])
  expect(unit(help.fight, 'a').heldBy).toBeUndefined()
})
test('pursuing a routed enemy can resume combat, failure closes pursuit, Hunter and Runner apply', () => {
  const { f, r, a, x } = field()
  x.retreated = true
  x.profile = 'wolf'
  expect(turn(f, r).result).toBe('Victory')
  expect(tacticPlan(f, r, chase).mode).toBe('snag')
  expect(() => tacticPlan(f, r, { ...chase, runner: true })).toThrow(/Runner/)
  grant(a, 'Runner')
  const fail = tacticResult(f, r, { ...chase, runner: true }, [13, 87])
  expect(fail.changes.a.stress).toBe(1)
  expect(tactics(fail.fight, r).fleeing).toEqual([])
  const caught = tacticResult(f, r, chase, [18, 24])
  Object.assign(x, caught.changes.x)
  expect(turn(caught.fight, r).result).toBe('')
  expect(tactics(caught.fight, r).fleeing).toEqual([])
})
test('a failed escape spends the action, success withdraws the soldier to Reserve', () => {
  const { f, r, a, x } = field()
  x.profile = 'wolf'
  const flee = { ...act, action: 'escape' }
  expect(preview(f, r, flee).mode).toBe('snag')
  const fail = resolve(f, r, flee, [24, 85])
  expect(turn(fail.fight, r).phase).toBe('Enemies')
  grant(a, 'Runner')
  expect(preview(f, r, { ...flee, feat: 'Runner' }).test?.skill).toBe('strength')
  expect(unit(resolve(f, r, flee, [23, 31]).fight, 'a').side).toBe('reserve')
})
test('all six soldier grades use ordinary and piercing protection and the right skill Snags', () => {
  const { a } = field()
  a.worn = true
  for (const [id, ordinary, pierced, agility, stealth] of [
    ['light-armour', 1, 0, 0, 0],
    ['medium-armour', 1, 0, 0, 1],
    ['heavy-armour', 2, 1, 1, 1],
    ['medium-plate', 2, 1, 0, 1],
    ['heavy-plate', 3, 2, 1, 1],
    ['full-plate', 3, 3, 1, 1],
  ] as const) {
    give(a, id)
    a.armourId = id
    expect([
      protection(a, false, 23),
      protection(a, true, 23),
      snags(a, 'agility').length,
      snags(a, 'stealth').length,
    ]).toEqual([ordinary, pierced, agility, stealth])
    expect(incoming(a, 4, false, 24).next).toBe(id === 'light-armour' ? 4 : 4 - ordinary)
    expect(incoming(a, 4, true, 23, true).next).toBe(4)
    expect(quantity(a, id, 0).worn).toBe(false)
  }
})
test('light armour reads the kept roll, and called shots bypass even full plate', () => {
  const { a, f, r, x } = field()
  give(a, 'light-armour', 'full-plate')
  a.armourId = 'light-armour'
  a.worn = true
  x.profile = 'regular'
  unit(f, 'a').spent = true
  const dodge = { ...act, action: 'defend', adjust: -2 }
  expect(resolve(f, r, dodge, [24, 83]).changes.a.damage).toBe(1)
  expect(resolve(f, r, dodge, [24, 84]).changes.a.damage).toBe(2)
  a.armourId = 'full-plate'
  expect(resolve(f, r, { ...dodge, adjust: 0, stance: 'called' }, [86]).changes.a.damage).toBe(3)
})
test('B2 · A combat task cannot bypass a head wound by selecting Shooting', () => {
  const { f, r, a } = field()
  a.damage = 3
  a.injuries = ['Head']
  const task = { ...act, action: 'task', skill: 'shooting' as const }
  expect(preview(f, r, task).errors).toContain('Head injury prevents shooting.')
  expect(() => resolve(f, r, task, [21])).toThrow(/Head/)
  expect(preview(f, r, { ...task, skill: 'lore' }).errors).toEqual([])
  a.damage = 2
  expect(preview(f, r, task).errors).toEqual([])
})
test('B5 · A prior enemy Snag blocks called shots even against an undefended target', () => {
  const { f, r, x } = field()
  unit(f, 'a').spent = true
  const called = { ...act, action: 'defend', stance: 'called' as const }
  expect(preview(f, r, called).called).toBe(true)
  for (const condition of ['exhausted', 'sick'] as const) {
    x[condition] = true
    expect(preview(f, r, called)).toMatchObject({ called: false, enemyShotBlocked: true })
    expect(() => resolve(f, r, called, [83])).toThrow(/existing Snag/)
    expect(() => resolve(f, r, { ...called, action: 'take' })).toThrow(/existing Snag/)
    expect(preview(f, r, { ...act, action: 'defend' }).errors).toEqual([])
    x[condition] = false
  }
  expect(preview(f, r, { ...called, enemySnag: true }).called).toBe(false)
  expect(preview(f, r, { ...called, arm: 1, distance: 81 }).called).toBe(false)
  expect(preview(f, r, { ...called, arm: 1, distance: 80 }).called).toBe(true)
  x.profile = 'shock'
  x.exhausted = true
  expect(preview(f, r, called).called).toBe(false)
  x.exhausted = false
  x.profile = 'regular'
  expect(preview(f, r, called).called).toBe(true)
})
test('B6 · Unhorsing replaces the mounted lance for replies and separate attacks only in this fight', () => {
  const { a, b, f, r, x } = field(true)
  x.profile = 'knight'
  give(a, 'halberd')
  const melee = { ...act, pc: 'b', arm: 1 }
  expect(preview(f, r, melee).enemyPierce).toBe(true)
  const hit = resolve(f, r, { ...act, action: 'weapon-halberd', hook: true }, [24])
  Object.assign(x, hit.changes.x)
  unit(hit.fight, 'b').spent = true
  const next = advance(hit.fight, r)
  Object.assign(x, next.changes.x)
  expect(preview(next.fight, r, melee)).toMatchObject({
    reply: true,
    errors: [],
    arm: { name: 'Pike', hit: 3, crit: 5 },
    enemyPierce: false,
  })
  expect(preview(next.fight, r, { ...melee, arm: 0 }).arm.name).toBe('Poleaxe')
  unit(next.fight, 'a').spent = unit(next.fight, 'b').spent = true
  b.worn = true
  const take = { ...melee, action: 'take' }
  expect(preview(next.fight, r, take).enemyPierce).toBe(false)
  expect(resolve(next.fight, r, take).changes.b.damage).toBe(2)
  expect(preview(f, r, melee)).toMatchObject({ arm: { name: 'Lance' }, enemyPierce: true })
})
test('NPC armour grades keep the original heavy plate key and distinguish piercing from bypass', () => {
  const { x } = field()
  x.customName = 'Officer'
  x.customWeapons = [{ name: 'Sword', hit: 3, crit: 5 }]
  for (const [name, ordinary, pierced] of [
    ['Armoured', 3, 4],
    ['Heavy armour', 2, 4],
    ['Plate armour', 2, 3],
    ['Plate', 2, 2],
  ] as [Quality, number, number][]) {
    x.customTraits = ['Aggressive', name]
    expect([strike(x, 4), strike(x, 4, true), strike(x, 4, true, true)]).toEqual([
      ordinary,
      pierced,
      4,
    ])
  }
})
test('convert existing loot once, merge by weight and share the same spear across both grips and throws', () => {
  const { a, f, r } = field()
  const original = structuredClone(a.enlistment)
  Object.assign(a, loot(a, 'Iron-tipped pole', 2, 5))
  const source = a.stock.at(-1)!.id
  Object.assign(a, equipStock(a, 'spear', 1, 0, source))
  expect(() => equipStock(a, 'spear', 1, 0, source)).toThrow()
  Object.assign(a, equipStock(a, 'spear', 1, 8))
  expect(a.stock.find((x) => x.id === 'spear')).toMatchObject({ quantity: 3, lb: 6 })
  expect(count(a, 'spear-2h')).toBe(3)
  const hit = resolve(f, r, { ...act, action: 'throw-spear-2h' }, [24])
  Object.assign(a, hit.changes.a)
  expect(count(a, 'spear')).toBe(2)
  expect(unit(hit.fight, 'a').thrown).toEqual(['spear'])
  expect(a.enlistment).toEqual(original)
  Object.assign(a, quantity(a, 'spear', 0))
  expect(actions(a).attacks.some((t) => t.id.includes('spear'))).toBe(false)
})
test('each equipment profile has its own art and only its old default is replaced', () => {
  const old: Record<string, string> = {
    Melee: 'sword',
    Ranged: 'target',
    Armour: 'shield',
    Ammunition: 'barrel',
    Supplies: 'item-bag',
  }
  expect(new Set(equipmentItems.map((item) => item.img)).size).toBe(equipmentItems.length)
  for (const { system, img, group } of equipmentItems) {
    expect(img).toMatch(/^icons\/[a-z-]+\/[a-z-]+\/[\w-]+\.webp$/)
    expect(catalogueImage(system.key, 'icons/svg/' + old[group] + '.svg')).toBe(img)
    expect(catalogueImage(system.key, img)).toBe(img)
    expect(catalogueImage(system.key, 'custom/art.webp')).toBe('custom/art.webp')
  }
  expect(catalogueImage('mace', 'icons/svg/shield.svg')).toBe('icons/svg/shield.svg')
  expect(catalogueImage(null, 'icons/svg/sword.svg')).toBe('icons/svg/sword.svg')
})

test('directory templates are unique and skip existing names or renamed profiles', () => {
  const keys = equipmentItems.map((i) => i.system.key)
  expect(new Set(keys).size).toBe(keys.length)
  expect(missingEquipment(equipmentItems)).toEqual([])
  expect(
    missingEquipment([
      { name: '  SHIELD ', system: { key: null } },
      { name: 'Battered steel', system: { key: 'voulge' } },
    ]).map((i) => i.system.key),
  ).toEqual(keys.filter((k) => k !== 'shield' && k !== 'voulge'))
  expect(equipmentItems.find((i) => i.system.key === 'voulge')?.system.lb).toBeNull()
})

test('issued supplies merge into enlistment stock at their unit weight', () => {
  const { a } = field()
  const before = count(a, 'days-rations')
  const original = structuredClone(a.enlistment.items)
  const rations = equipmentItems.find((i) => i.system.key === 'days-rations')!
  expect(rations.system.lb).toBe(2)
  Object.assign(a, equipStock(a, rations.system.key, 2, rations.system.lb!))
  expect(count(a, 'days-rations')).toBe(before + 2)
  expect(a.stock.filter((i) => i.id === 'days-rations')).toHaveLength(1)
  expect(a.enlistment.items).toEqual(original)
  expect(() => equipStock(a, 'not-an-item', 1, 0)).toThrow()
})

test('the full weapon catalogue creates unique, usable sheet entries and enforces hands and Heavy', () => {
  const { a } = field()
  const ids = catalogue.filter((c) => ['Melee', 'Ranged'].includes(c.group)).map((c) => c.id)
  give(a, ...ids)
  const list = weaponsFor(a).map((w) => w.id)
  expect(new Set(list).size).toBe(list.length)
  expect(ids.filter((id) => !list.includes(id))).toEqual([])
  a.shield = true
  const pike = actions(a).attacks.find((t) => t.id === 'weapon-pike')!
  expect(pike.skill).toBe('strength')
  expect(physicalLimits(a, pike)).toContain('This weapon requires both hands.')
})
test('Heft, Precise, Reach, Awkward, Impact and Hooked change the actual attack', () => {
  const { f, r, a, x } = field()
  give(a, 'mace', 'shortsword', 'halberd', 'greataxe')
  const mace = { ...act, action: 'weapon-mace', feat: 'Heft' }
  expect(resolve(f, r, mace, [24]).changes.x.damage).toBe(3)
  expect(resolve(f, r, mace, [87]).changes.a.stress).toBeGreaterThan(0)
  const pole = { ...act, action: 'weapon-halberd', context: ['Reach'], hook: true }
  expect(preview(f, r, pole).net).toBe(1)
  expect(preview(f, r, { ...pole, context: ['Reach', 'Awkward'] }).net).toBe(0)
  const unhorse = resolve(f, r, pole, [24])
  expect(unit(unhorse.fight, 'x').unhorsed).toBe(true)
  expect(unhorse.changes.x.damage).toBe(1)
  expect(preview(f, r, { ...act, action: 'weapon-greataxe', context: ['Impact'] }).net).toBe(1)
  x.customName = 'Duellist'
  x.customWeapons = [{ name: 'Knife', hit: 2, crit: 4 }]
  const precise = resolve(f, r, { ...act, action: 'weapon-shortsword', stance: 'called' }, [24, 31])
  expect(precise.changes.x.damage).toBe(4)
})
test('arbalest and crossbow spend shared bolts and keep independent reload actions', () => {
  const { f, r, a } = field()
  give(a, 'arbalest', 'crossbow', 'bolts', 'bolts')
  const fire = { ...act, action: 'weapon-arbalest' }
  const first = resolve(f, r, fire, [24])
  Object.assign(a, first.changes.a)
  expect(count(a, 'bolts')).toBe(1)
  const next = advance(first.fight, r).fight
  const second = resolve(next, r, { ...act, action: 'weapon-crossbow' }, [24])
  Object.assign(a, second.changes.a)
  expect(count(a, 'bolts')).toBe(0)
  const round = advance(second.fight, r).fight
  expect(unit(round, 'a').loads).toEqual({ arbalest: 3, crossbow: 1 })
  const reload = resolve(round, r, { ...act, action: 'reload-crossbow' })
  expect(unit(reload.fight, 'a').loads).toEqual({ arbalest: 3 })
  give(a, 'bolts')
  grant(a, 'Rapid Reload')
  const hints = preview(f, r, { ...fire, feat: 'Rapid Reload' }).reasons
  expect(hints).toContain('Reload · 2 actions after firing.')
  expect(hints).not.toContain('No reload action after this shot.')
  expect(
    preview(f, r, { ...act, action: 'weapon-crossbow', feat: 'Rapid Reload' }).reasons,
  ).toContain('No reload action after this shot.')
  expect(
    techniques(
      a,
      actions(a).attacks.find((t) => t.id === fire.action)!,
      true,
    ),
  ).toContain('Rapid Reload')
  expect(unit(resolve(f, r, { ...fire, feat: 'Rapid Reload' }, [24]).fight, 'a').reload).toBe(2)
})
test('sprinting checks current armour, injuries and load before taking the action', () => {
  const { f, r, a } = field()
  const sprint = { ...act, action: 'sprint' }
  a.worn = true
  expect(() => resolve(f, r, sprint)).toThrow(/before sprinting/)
  give(a, 'light-armour')
  a.armourId = 'light-armour'
  expect(unit(resolve(f, r, sprint).fight, 'a').spent).toBe(true)
  a.conditions.Overencumbered = true
  expect(() => resolve(f, r, sprint)).toThrow(/overencumbered/)
  a.conditions.Overencumbered = false
  a.damage = 3
  a.injuries = ['Chest']
  expect(() => resolve(f, r, sprint)).toThrow(/injury/)
})
test('an armour-ignoring attack bypasses full plate both in a ruling and in a normal defence', () => {
  const { a, f, r, x } = field()
  give(a, 'full-plate')
  a.armourId = 'full-plate'
  a.worn = true
  x.profile = 'elephant'
  unit(f, 'a').spent = true
  expect(resolve(f, r, { ...act, action: 'defend' }, [87, 86]).changes.a.damage).toBe(4)
  const ruling = { actor: 'x', target: 'a', action: 'hit' as const, severity: 4, piercing: true }
  expect(referee(f, r, ruling).changes.a.damage).toBe(1)
  expect(referee(f, r, { ...ruling, bypass: true }).changes.a.damage).toBe(4)
})
test('an older fight keeps the issued crossbow reload, while a newly acquired bow stays available', () => {
  const { a, f, r } = field()
  give(a, 'crossbow', 'bolts', 'hunting-bow', 'arrows')
  unit(f, 'a').reload = 1
  const choices = options(f, r, 'a', 'x').map((o) => o.key)
  expect(choices).toContain('weapon-hunting-bow')
  expect(choices).not.toContain('weapon-crossbow')
  expect(unit(resolve(f, r, { ...act, action: 'reload' }).fight, 'a').reload).toBe(0)
})
test('a newly readied shield affects both sheet and board until lost, stunned or restrained', () => {
  const { a, f, r } = field()
  give(a, 'shield')
  a.shield = true
  const sword = actions(a).attacks.find((t) => t.id === act.action)!
  expect(sheetPlan(a, sword).plus).toContain('Shield')
  expect(preview(f, r, act).net).toBe(1)
  expect(quantity(a, 'shield', 0).shield).toBe(false)
  a.damage = 1
  expect(sheetPlan(a, sword).plus).not.toContain('Shield')
  a.damage = 0
  const y: Enemy = { profile: 'guard', damage: 0, retreated: false, notes: '' }
  r.names.y = 'Other guard'
  r.npc.y = y
  const next = start(r)
  unit(next, 'a').spent = true
  unit(next, 'a').heldBy = 'y'
  expect(preview(next, r, { ...act, action: 'defend' }).net).toBe(-1)
})

test.each([
  ['stealth', 'opposition routed', 'company', 'checked', 'opposition'],
  ['alertness', 'company', 'checked', 'opposition', 'company routed'],
] as const)(
  'G1 · all four %s outcomes respect sides, reserves and the objective',
  (kind, ...expected) => {
    const { a, r, f } = field(true)
    unit(f, 'b').side = 'reserve'
    a.skills[kind].rating = 60
    f.objective = { name: 'Recover orders', rule: 'manual', result: '', detail: '' }
    for (const [i, die] of [11, 24, 83, 99].entries()) {
      const res = tacticResult(f, r, { ...order, kind }, [die])
      expect(res.fight.opening).toBe(expected[i])
      expect(res.fight.objective).toEqual(f.objective)
      expect(res.changes.b).toBeUndefined()
      expect(unit(res.fight, 'b').side).toBe('reserve')
      if (expected[i] === 'opposition routed') {
        expect(res.changes.x.retreated).toBe(true)
        expect(res.lines.join()).toContain('Recover orders · Objective still open')
        expect(res.lines.join()).toContain('Available for pursuit')
        const after = { ...r, npc: { x: { ...r.npc.x, retreated: true } } }
        expect(turn(res.fight, after).result).toBe('')
        expect(tactics(res.fight, after).fleeing).toContain('x')
      }
      if (expected[i] === 'company routed') expect(unit(res.fight, 'a').side).toBe('reserve')
    }
    unit(f, 'a').side = 'opposition'
    unit(f, 'x').side = 'company'
    expect(tacticResult(f, r, { ...order, kind }, [11]).fight.opening).toBe(
      kind === 'stealth' ? 'company routed' : 'opposition',
    )
  },
)
