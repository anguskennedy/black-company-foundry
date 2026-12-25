// Read-only observations for RULEBOOK-AUDIT.md. Run from the repository root.
// Uses the project's own exported soldiers and rule functions. No world or dice service.
import { runnerImport } from 'vite'
import { resolve as absolutePath } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const read = async (file) => (await runnerImport(absolutePath(file), { configFile: false })).module
const { example } = await read('tests/fixtures.ts')
const { shared } = await read('src/files.ts')
const { newSoldier, incoming, injuryRecovery, actions, resolveTest, damage } =
  await read('foundry/play.ts')
const { start, preview, resolve, options, turn, unit, move, noDodge } =
  await read('foundry/skirmish.ts')
const { basic, plan, resolveMagic } = await read('foundry/sorcery.ts')
const { spells } = await read('src/rules/spells.ts')
const { CompanySheet } = await read('foundry/sheet.tsx')
const { BattleSheet } = await read('foundry/battle-sheet.tsx')
const soldier = (caster = false, changes = {}) => newSoldier(shared(example(caster, changes)))

const enemy = (profile) => ({ profile, damage: 0, retreated: false, notes: '' })
function encounter(a = soldier(), b = soldier(true)) {
  const r = {
    pc: { a, b },
    npc: { x: enemy('regular'), y: enemy('heavy') },
    names: { a: 'A', b: 'B', x: 'X', y: 'Y' },
  }
  return { r, f: start(r), a, b }
}
const sword = { ...move, pc: 'a', foe: 'x', distance: 1, action: 'weapon-sword' }
const aid = { ...sword, pc: 'b', action: 'aid', patient: 'a' }
const observe = (id, sample, data) => console.log(id, sample, JSON.stringify(data))

// Emulate the sheet's Apply hit and Return to Maimed updates using the same fields.
{
  const { a } = encounter()
  Object.assign(a, { damage: 4, dyingSuccess: 2, dyingFailure: 1 })
  const save = actions(a).specials.find((t) => t.id === 'dying')
  Object.assign(a, resolveTest(a, save, 'normal', [23]).changes)
  a.damage = 3
  Object.assign(a, incoming(a, 1, true).changes)
  observe('H1', 'new Dying episode', [damage[a.damage], a.dyingSuccess, a.dyingFailure])
}
{
  const { r, f, a } = encounter()
  for (const level of [4, 5]) {
    a.damage = level
    const attack = actions(a).attacks.find((t) => t.id === 'weapon-sword')
    let result
    try {
      result = attack ? resolveTest(a, attack, 'normal', [30]).outcome : 'no attack'
    } catch (e) {
      result = e.message
    }
    const html = renderToStaticMarkup(
      createElement(CompanySheet, { name: 'A', live: a, editable: true }),
    )
    const button = html.match(/<button[^>]+class="bc-primary"[^>]*>/)?.[0]
    observe('H2', damage[level], {
      rollButton: button,
      sheetTest: result,
      board: options(f, r, 'a', 'x').length,
    })
  }
  Object.assign(a, { damage: 3, injuries: ['Left leg'] })
  Object.assign(a, injuryRecovery(a, 2), { damage: 2 })
  observe('H3', 'formerly Maimed leg, now Wounded', {
    noDodge: noDodge(a),
    history: a.injuryHistory,
  })
  a.conditions.Sick = true
  const result = resolve(f, r, aid, [11])
  observe('H4', 'critical first aid while Sick', damage[result.changes.a.damage ?? a.damage])
}
{
  const { a } = encounter(soldier(false, { feat: 94, special: 'Spear' }))
  Object.assign(a, { damage: 2, treated: true })
  Object.assign(a, incoming(a, 1, true).changes)
  observe('H5', 'Toughened after a Stunned hit', { state: damage[a.damage], treated: a.treated })
  const other = encounter()
  Object.assign(other.a, incoming(other.a, 3, false).changes)
  observe('H6', 'Apply hit on sheet during skirmish', {
    state: damage[other.a.damage],
    firstAction: options(other.f, other.r, 'a', 'x')[0]?.key,
  })
  const board = encounter()
  board.f.pending = 'y'
  const hit = resolve(board.f, board.r, { ...sword, foe: 'y', action: 'take' })
  observe('H6', 'same hit on board, heavy infantry sword vs mail', {
    state: damage[hit.changes.a.damage],
    skip: unit(hit.fight, 'a').skip,
  })
}
{
  const { r, f } = encounter()
  for (const u of f.units) u.spent = !!r.pc[u.id]
  unit(f, 'y').reload = 1
  const after = resolve(f, r, { ...sword, action: 'defend' }, [40, 50]).fight
  observe('C1', 'first guard attacks before second reloads', {
    phase: turn(after, r).phase,
    reloadChoices: options(after, r, 'a', 'y').map((o) => o.key),
  })
  const reload = resolve(f, r, { ...sword, action: 'reload', foe: 'y' }).fight
  observe('C1', 'second guard reloads first', turn(reload, r).targets)
  const longShot = encounter()
  longShot.f.pending = 'y'
  const called = preview(longShot.f, longShot.r, {
    ...sword,
    foe: 'y',
    action: 'defend',
    arm: 1,
    distance: 90,
    stance: 'called',
  })
  observe('C2', 'enemy called shot beyond base range', {
    reasons: called.reasons,
    errors: called.errors,
  })
}
{
  const { r, f, a } = encounter()
  Object.assign(a.conditions, { Exhausted: true, Sick: true, Overencumbered: true })
  f.pending = 'x'
  const test = { ...sword, action: 'defend', pay: true }
  const p = preview(f, r, test)
  let result
  try {
    result = resolve(f, r, test, [37]).outcome
  } catch (e) {
    result = e.message
  }
  observe('C3', 'three Agility Snags and Wary', {
    net: p.net,
    mode: p.mode,
    errors: p.errors,
    result,
  })
}
{
  const { r, f, a } = encounter(soldier(false, { flaw: 77 }), soldier(true, { flaw: 84 }))
  const alert = actions(a).checks.find((t) => t.skill === 'alertness')
  observe('T1', 'failed Nervous Alertness test', resolveTest(a, alert, 'normal', [91]).changes)
  const shot = preview(f, r, {
    ...sword,
    pc: 'b',
    foe: 'y',
    action: 'weapon-crossbow',
    distance: 17,
  })
  observe('T1', 'One Eye against a shield', shot.reasons)
  const m = encounter(soldier(), soldier(false, { feat: 79, special: 'Spear' }))
  m.a.damage = 2
  observe(
    'T1',
    'Stitches treatment skills',
    options(m.f, m.r, 'b', 'x').filter((o) => o.label.includes('First aid')),
  )
}
{
  const { r, f, b } = encounter(soldier(), soldier(true, { spell10: 'Blast (Cold)' }))
  b.spent = ['blast-fire']
  const blast = { ...sword, pc: 'b', action: 'wound', blastId: 'blast-cold' }
  const p = preview(f, r, blast)
  const cold = plan(b, 'blast-cold', { ...basic, ingredient: true, spend: { damage: 1 } })
  observe('M1', 'spent Fire, fresh Cold', {
    board: p.errors,
    sheet: cold.errors,
    energy: p.magic?.id,
    spent: resolve(f, r, blast, [42]).changes.b.spent,
  })
  const c = soldier(true)
  Object.assign(
    c,
    resolveMagic(c, { action: 'prepare', id: 'blast-fire', choices: basic }, [20]).changes,
  )
  const req = { action: 'cast', id: 'resistance', choices: basic }
  Object.assign(c, resolveMagic(c, req).changes)
  const held = c.focus.id
  const combat = encounter(soldier(), c)
  const cancelled = resolve(combat.f, combat.r, { ...sword, pc: 'b', action: 'cancel-blast-fire' })
  Object.assign(c, cancelled.changes.b)
  observe('M2', 'cancel a preparation as an action', {
    before: held,
    after: c.focus.id,
    spent: unit(cancelled.fight, 'b').spent,
    stress: c.stress,
  })
  const library = soldier(true)
  library.enlistment.spells = structuredClone(spells)
  const unplanned = spells.filter((sp) => plan(library, sp.id).errors.length).map((sp) => sp.name)
  observe('M3', 'catalogue baseline planning only', {
    total: spells.length,
    unplanned,
    vitality: Object.keys(plan(library, 'vitality').fields),
  })
}
{
  const { r, f } = encounter()
  f.objective = {
    name: 'Take prisoners',
    detail: 'Bring both back alive.',
    rule: 'manual',
    result: '',
  }
  for (const npc of Object.values(r.npc)) npc.retreated = true
  const afterRetreat = turn(f, r).result
  f.objective.result = 'Defeat'
  const html = renderToStaticMarkup(
    createElement(BattleSheet, {
      name: 'The gate',
      r,
      f,
      images: {},
      distances: {},
      owned: [],
      gm: true,
      undo: false,
    }),
  )
  observe('G1', 'manual capture objective after the last opponent retreats', {
    pendingAfterRetreat: !afterRetreat,
    objectiveVisible: html.includes('Take prisoners') && html.includes('Bring both back alive.'),
    gmDecision: turn(f, r).result,
    sampleText: html.includes('Break the line') || html.includes('The road is open'),
  })
}
