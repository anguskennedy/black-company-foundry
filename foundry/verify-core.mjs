// Exercise the built package with an installed core's common data classes, without starting a world.
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { staged, publishedManifest } from './distribution.mjs'
const app =
  process.env.FOUNDRY_APP || '/Applications/Foundry Virtual Tabletop.app/Contents/Resources/app'
const pkg = 'output/foundry/black-company'
const json = async (path) => JSON.parse(await readFile(path, 'utf8'))
const { release } = await json(join(app, 'package.json'))
assert.equal(release.generation, 14)
assert.equal(release.build, 371)
const core = await import(pathToFileURL(join(app, 'common/server.mjs')))
globalThis.release = { ...release, version: release.generation + '.' + release.build }
globalThis.getDocumentClass = (name) => core.documents['Base' + name]
const system = new core.packages.BaseSystem(await json(join(pkg, 'system.json')), { strict: true })
assert.equal(system.availability, core.CONST.PACKAGE_AVAILABILITY_CODES.VERIFIED)
assert.equal(system.version, publishedManifest.version)
const candidate = new core.packages.BaseSystem(await json(join(staged, 'system.json')), {
  strict: true,
})
assert.equal(candidate.availability, core.CONST.PACKAGE_AVAILABILITY_CODES.VERIFIED)
for (const key of [
  'id', 'version', 'license', 'readme', 'changelog', 'url', 'bugs', 'manifest', 'download',
]) {
  assert.equal(candidate[key], publishedManifest[key], key)
}
const cover = system.media.find((entry) => entry.type === 'setup')
const coverPath = cover?.thumbnail || cover?.url
assert.equal(coverPath, `systems/${system.id}/company-cover.webp`)
for (const { type, url } of publishedManifest.media) {
  assert.equal(candidate.media.find((entry) => entry.type === type)?.url, url)
}
const artwork = await readFile(join(pkg, coverPath.slice(`systems/${system.id}/`.length)))
assert.equal(artwork.toString('ascii', 8, 12), 'WEBP')
const hooks = {}
let Sheet
let panel
let ordersPanel
globalThis.CONFIG = { ui: { combat: class {} }, Actor: { dataModels: {} }, Item: { dataModels: {} } }
const register = (name, cb) => {
  const prev = hooks[name]
  hooks[name] = prev
    ? (...args) => {
        const first = prev(...args)
        return cb(...args) ?? first
      }
    : cb
}
foundry.helpers = { Hooks: { once: register, on: register } }
foundry.applications = {
  api: {
    ApplicationV2: class {
      async close() {
        this.rendered = false
      }
      async render() {
        this.rendered = true
        if (this.scene) ordersPanel = this
        else panel = this
      }
    },
  },
  sheets: { ActorSheetV2: class {}, ItemSheetV2: class {} },
  apps: {
    DocumentSheetConfig: {
      registerSheet(_actor, _id, sheet, options) {
        if (options.types.includes('soldier')) Sheet = sheet
      },
    },
  },
}
let created
class Combat {
  static async create(data) {
    // Creating a started Combat in core 14 runs turn events before previous exists.
    assert.equal(data.round, 0)
    const combat = Object.assign(new Combat(), data, {
      scene: canvas.scene,
      id: 'battle',
      combatants: new core.utils.Collection(
        data.combatants.map((c) => [
          c.tokenId,
          { ...c, id: c.tokenId, token: canvas.scene.tokens.get(c.tokenId) },
        ]),
      ),
    })
    game.combats.set(combat.id, combat)
    created = combat
    return combat
  }
  getFlag(scope, key) {
    return this.flags[scope][key]
  }
  async update({ combatants, ...changes }, options) {
    assert.notEqual(hooks.preUpdateCombat(this, changes, options), false)
    for (const [k, v] of Object.entries(changes)) core.utils.setProperty(this, k, v)
    for (const { _id, defeated } of combatants ?? []) this.combatants.get(_id).defeated = defeated
    return this
  }
}
foundry.documents = {
  ...core.documents,
  Combat,
  Actor: class extends core.documents.BaseActor {
    static async updateDocuments(rows) {
      const updated = []
      for (const { _id, ...fields } of rows) {
        const actor = game.actors.get(_id)
        const diff = actor.system.updateSource(core.utils.expandObject(fields).system)
        if (Object.keys(diff).length) updated.push(actor)
      }
      return updated
    }
  },
  ChatMessage: { getSpeaker: () => ({}) },
}
await import(pathToFileURL(join(pkg, 'company.mjs')))
const squadSettings = new Map()
globalThis.CONST = core.CONST
globalThis.game = {
  settings: { register: (id, key, config) => squadSettings.set(key, config.default) },
}
hooks.init()
const Equipment = CONFIG.Item.dataModels.equipment
assert.ok(system.documentTypes.Item.equipment)
assert.equal(new Equipment({}, { strict: true }).lb, null)
assert.equal(new Equipment({key:'arrows',lb:0.1}, { strict: true }).lb, 0.1)
assert.throws(() => new Equipment({key:'missing-item'}, { strict: true }))
const Enemy = CONFIG.Actor.dataModels.npc
const npc = new Enemy({}, { strict: true })
assert.equal(npc.profile, 'watch')
npc.updateSource({ profile: 'elite', damage: 2, retreated: true })
const copy = new Enemy(npc.toObject(), { strict: true })
assert.equal(copy.profile, 'elite')
assert.equal(copy.retreated, true)
assert.equal(copy.damage, 2)
const custom = new Enemy(
  {
    customName: 'Hunter',
    customTraits: ['Guarded', 'Cautious'],
    customWeapons: [{ name: 'Pole', hit: 2, crit: 4 }],
  },
  { strict: true },
)
assert.equal(new Enemy(custom.toObject(), { strict: true }).customWeapons[0].name, 'Pole')
const Soldier = CONFIG.Actor.dataModels.soldier
const enlistment = await json(join(pkg, 'stitch.json'))
const blank = new Soldier({}, { strict: true })
assert.equal(blank.enlistment, null)
assert.equal(blank.weakenedDays, 0)
assert.equal(blank.resilientFocus, false)
assert.equal(blank.questionsLeft, 0)
const stitch = new Soldier(
  { enlistment, skills: structuredClone(enlistment.skills), worn: true },
  { strict: true },
)
assert.equal(stitch.skills.melee.rating, 70)
assert.equal(stitch.enlistment.soldierId, enlistment.soldierId)
stitch.updateSource({
  'skills.melee.advancement': true,
  damage: 2,
  stress: 1,
  'conditions.Sick': true,
  injuries: ['Left arm'],
})
const restored = new Soldier(stitch.toObject(), { strict: true })
assert.equal(restored.skills.melee.advancement, true)
assert.equal(restored.damage, 2)
assert.equal(restored.unconscious, false)
assert.equal(
  new Soldier({ ...stitch.toObject(), unconscious: true }, { strict: true }).unconscious,
  true,
)
assert.equal(restored.stress, 1)
assert.equal(restored.conditions.Sick, true)
assert.deepEqual(restored.injuries, ['Left arm'])
assert.deepEqual(restored.injuryHistory, [])
assert.equal(restored.woundCount, 0)
assert.equal(restored.enlistment.skills.melee.advancement, false)
assert.deepEqual(restored.spent, [])
assert.deepEqual(restored.prepared, [])
assert.equal(restored.focus.id, '')
const caster = await json(join(pkg, 'flint.json'))
assert.equal(caster.spells.length, 10)
assert.equal(caster.nickname, 'Flint')
const flint = new Soldier(
  { enlistment: caster, skills: structuredClone(caster.skills) },
  { strict: true },
)
assert.equal(flint.skills.power.rating, 60)
flint.updateSource({
  spent: ['blast-fire'],
  prepared: [{ id: 'blast-fire', details: '20 yd · Wounded', focused: false }],
  focus: { id: 'sense', details: '50 yd radius' },
  stress: 1,
})
const reloaded = new Soldier(flint.toObject(), { strict: true })
assert.equal(reloaded.focus.id, 'sense')
assert.equal(reloaded.prepared[0].details, '20 yd · Wounded')
assert.deepEqual(reloaded.spent, ['blast-fire'])
assert.equal(reloaded.enlistment.spells[0].outOfIngredients, false)
reloaded.updateSource({ spent: [], prepared: [], focus: { id: '', details: '' } })
assert.deepEqual(reloaded.prepared, [])
assert.equal(reloaded.focus.id, '')
// Exercise the production sheet adapter. Only the client UI and transport are
// stubbed. Private dice must never offer a public decision or update the Actor.
const sheet = new Sheet()
sheet.isEditable = true
const updates = []
sheet.actor = {
  system: flint,
  update: (patch) => {
    updates.push(patch)
    return true
  },
}
let visibility = 'blind'
let sent
let promptCount = 0
let failSquadSave = false
globalThis.game = {
  settings: {
    get: (id, key) => (id === 'black-company' ? squadSettings.get(key) : visibility),
    set: async (id, key, value) => {
      assert.equal(id, 'black-company')
      if (failSquadSave) throw Error('Squad save failed')
      squadSettings.set(key, value)
    },
  },
}
globalThis.document = { createElement: () => ({ append() {}, outerHTML: '<section></section>' }) }
foundry.applications.api = {
  DialogV2: {
    confirm: () => {
      promptCount++
      return true
    },
  },
}
foundry.dice = {
  Roll: class {
    constructor(formula) {
      assert.equal(formula, '1d100')
    }
    evaluate({ allowInteractive }) {
      assert.equal(allowInteractive, visibility !== 'blind')
      this.dice = [{ results: [{ result: 73 }] }]
      return this
    }
    toMessage(_data, options) {
      sent = options.messageMode
      return true
    }
  },
}
const request = {
  action: 'cast',
  id: 'wind-talent',
  choices: {
    mode: 'auto',
    spend: { range: 1 },
    time: 0,
    helpers: 0,
    ingredient: true,
    exertion: false,
    exhaust: false,
    taglock: false,
    dark: false,
    expert: false,
  },
}
for (const mode of ['blind', 'self', 'gm']) {
  visibility = mode
  assert.equal(await sheet.magic(request), false)
  assert.equal(sent, mode)
  assert.equal(promptCount, 0)
  assert.equal(updates.length, 0)
}
visibility = 'public'
assert.equal(await sheet.magic(request), true)
assert.equal(sent, 'public')
assert.equal(promptCount, 1)
assert.equal(updates.length, 1)
assert.deepEqual(updates[0]['system.spent'], ['blast-fire', 'wind-talent'])
assert.equal(updates[0]['system.stress'], 2)
assert.equal(updates[0]['system.focus'].id, 'wind-talent')
foundry.applications.api.DialogV2.confirm = () => {
  flint.updateSource({ stress: 2 })
  return true
}
await assert.rejects(sheet.magic(request), /changed during the action/)
assert.equal(updates.length, 1)
sheet.isEditable = false
await assert.rejects(sheet.magic(request), /owner/)
assert.equal(updates.length, 1)
// Exercise the bundled skirmish through its real tracker and chat hooks. Use
// core collections and strict data models, stubbing only the client and transport.
const gm = { isGM: true }
const player = { isGM: false }
const hero = new Soldier(
  { enlistment, skills: structuredClone(enlistment.skills), worn: true },
  { strict: true },
)
const foe = new Enemy({}, { strict: true })
game.user = gm
game.actors = new core.utils.Collection([
  [
    'hero',
    {
      id: 'hero',
      name: 'Stitch',
      type: 'soldier',
      system: hero,
      isOwner: true,
      testUserPermission: (user) => user === player,
    },
  ],
  ['foe', { id: 'foe', name: 'Wick', type: 'npc', system: foe }],
  [
    'medic',
    {
      id: 'medic',
      name: 'Flint',
      type: 'soldier',
      isOwner: true,
      testUserPermission: (user) => user === player,
      system: new Soldier(
        { enlistment: caster, skills: structuredClone(caster.skills) },
        { strict: true },
      ),
    },
  ],
])
game.combats = new core.utils.Collection()
const tokens = new core.utils.Collection(
  ['hero', 'foe', 'medic'].map((k, i) => [
    k,
    {
      id: k,
      actorId: k,
      actorLink: true,
      name: k,
      texture: {},
      _source: { x: [0, 420, 60][i], y: 0, elevation: 0, level: 'lower' },
      getCenterPoint(pos) {
        return { x: pos.x + 30, y: pos.y + 30, elevation: pos.elevation }
      },
    },
  ]),
)
globalThis.canvas = {
  scene: {
    id: 'ford',
    name: 'Cinder Ford',
    tokens,
    grid: { size: 60, distance: 1 },
    updateEmbeddedDocuments(type, positions, options) {
      assert.equal(type, 'Token')
      for (const { _id, ...pos } of positions) {
        assert.deepEqual(options.movement[_id].waypoints, [{ ...pos, action: 'displace' }])
        Object.assign(tokens.get(_id)._source, pos)
      }
    },
  },
}
globalThis.ui = {
  notifications: {
    info() {},
    error(message) {
      throw Error(message)
    },
  },
}
const element = () => ({
  get childElementCount() {
    return this.children.length
  },
  children: [],
  append(child) {
    this.children.push(child)
  },
  textContent: '',
  get outerHTML() {
    return this.textContent + this.children.map((e) => e.outerHTML).join(' ')
  },
})
document.createElement = element
const tracker = new CONFIG.ui.combat()
await tracker._onCombatCreate()
assert.equal(game.combats.size, 0)
const setup = (await ordersPanel._renderHTML()).props
const objective = {
  name: 'Escort the patrol',
  detail: 'Get everyone home',
  rule: 'rout',
  result: '',
}
await setup.save({
  roles: { hero: 'company', medic: 'company', foe: 'opposition' },
  objective,
  goal: 4,
})
assert.equal(created.round, 1)
assert.equal(created.combatants.size, 3)
const board = async () => (await panel._renderHTML()).props
const hit = {
  pc: 'hero',
  foe: 'foe',
  distance: 7,
  action: 'weapon-sword',
  arm: 0,
  stance: 'ordinary',
  momentum: 'damage',
  pressure: false,
  edge: true,
  pay: false,
  adjust: 0,
}
let message
let combatDie = 42
foundry.dice.Roll = class {
  constructor(formula) {
    this.formula = formula
  }
  evaluate() {
    this.dice = [
      { results: Array.from({ length: parseInt(this.formula) }, () => ({ result: combatDie })) },
    ]
    return this
  }
  toMessage(data) {
    message = {
      ...data,
      author: game.user,
      rolls: [this],
      whisper: [],
      getFlag(scope, key) {
        return this.flags?.[scope]?.[key]
      },
      update() {},
    }
    return message
  }
}
const first = await board()
assert.equal(first.distances['medic:hero'], 1)
assert.equal(first.distances['medic:foe'], 6)
// An animated frame may be anywhere on the way to the persisted location.
tokens.get('hero').x = 179
assert.equal((await board()).distances['hero:foe'], 7)
// Token elevation is in scene units, even while the sprite is on a different floor.
{
  const grid = canvas.scene.grid
  const attacker = tokens.get('hero')
  const target = tokens.get('foe')
  const original = { ...target._source }
  canvas.scene.grid = { size: 100, distance: 5, units: 'ft' }
  attacker._source.elevation = 40
  Object.assign(target._source, { x: 0, elevation: 100, level: 'upper' })
  target.elevation = 40
  const above = await board()
  assert.equal(above.distances['hero:foe'], 20)
  assert.equal(above.distances['foe:hero'], 20)
  assert.equal(above.distances['foe:foe'], 0)
  await assert.rejects(above.run({ ...hit, distance: 20 }), /fighting range/)
  Object.assign(target._source, { x: 100, y: -400 })
  assert.equal((await board()).distances['hero:foe'], 21.1)
  Object.assign(target._source, { x: 0, y: 0, elevation: 40 })
  assert.equal((await board()).distances['hero:foe'], 0)
  canvas.scene.grid = { size: 60, distance: 1, units: 'metres' }
  attacker._source.elevation = -3
  Object.assign(target._source, { x: 240, elevation: 0, level: 'lower' })
  assert.equal((await board()).distances['hero:foe'], 5.5)
  attacker._source.elevation = 0
  delete target.elevation
  Object.assign(target._source, original)
  canvas.scene.grid = grid
  const beforeClimb = await board()
  target._source.elevation = 8
  await assert.rejects(beforeClimb.run(hit), /fighting range/)
  target._source.elevation = 0
  assert.equal(message, undefined)
}
visibility = 'blind'
await assert.rejects(first.run(hit), /Select Public/)
assert.equal(message, undefined)
visibility = 'public'
game.user = player
await (await board()).run(hit)
assert.equal(foe.damage, 0)
game.user = gm
const card = element()
hooks.renderChatMessageHTML(message, card)
foundry.applications.api.DialogV2.confirm = () => true
await card.children[0].children[0].onclick()
assert.equal(foe.damage, 3)
assert.equal(created.combatants.get('foe').defeated, true)
assert.equal((await board()).f.hits, 1)
await assert.rejects(first.run(hit), /encounter changed/)
await (await board()).run('undo')
assert.equal(foe.damage, 0)
assert.equal(created.combatants.get('foe').defeated, false)
const whileMoving = await board()
tokens.get('hero')._source.x = -240
await assert.rejects(whileMoving.run(hit), /fighting range/)
assert.equal(foe.damage, 0)
tokens.get('hero')._source.x = 120
await whileMoving.run(hit)
assert.equal(foe.damage, 3)
assert.equal((await board()).f.attacks.hit, 1)
await (await board()).run('ranks', { allies: 21, foes: 30 })
await (await board()).run('losses')
assert.equal((await board()).f.ranks.wounded.foes, 3)
await assert.rejects((await board()).run('losses'), /once/)
await (await board()).run('undo')
assert.equal((await board()).f.ranks.wounded.foes, 0)
await (await board()).run('ranks', { allies: 0, foes: 0 })
Object.assign(tokens.get('hero')._source, { elevation: 20, level: 'upper' })
await (await board()).run('restart')
assert.equal(tokens.get('hero')._source.x, 0)
assert.equal(tokens.get('hero')._source.elevation, 0)
assert.equal(tokens.get('hero')._source.level, 'lower')
assert.equal(foe.damage, 0)
assert.equal((await board()).f.hits, 0)
assert.equal((await board()).undo, false)
await (await board()).run('consciousness', 'hero')
assert.equal(hero.unconscious, true)
assert.equal(created.combatants.get('hero').defeated, true)
await (await board()).run('undo')
assert.equal(hero.unconscious, false)
assert.equal(created.combatants.get('hero').defeated, false)
hero.updateSource({ damage: 4, unconscious: true, injuries: ['Head'] })
await (await board()).run({ ...hit, pc: 'medic', action: 'aid', patient: 'hero', distance: 1 })
assert.equal(hero.damage, 3)
assert.equal(hero.unconscious, true)
assert.match(message.content, /Patient · hero · 1 yd/)
// Replay a saved encounter from 0.3.0.
const flags = created.flags['black-company']
const legacy = JSON.parse(flags.initial)
delete legacy.actors.hero.unconscious
delete legacy.actors.hero.injuryHistory
delete legacy.actors.hero.woundCount
flags.initial = JSON.stringify(legacy)
await (await board()).run('restart')
assert.equal(hero.unconscious, false)
assert.equal(hero.damage, 0)
// Drive a genuine sheet hit, a correction, Undo and a pre-0.3.2 Replay.
game.combat = created
sheet.isEditable = true
sheet.actor = game.actors.get('hero')
sheet.actor.update = (patch) => {
  hero.updateSource(core.utils.expandObject(patch).system)
  return true
}
// The sheet must distinguish an incapacitated soldier from an unconscious one.
hero.updateSource({ prepared: [{ id: 'sense', focused: true, details: 'Watch' }] })
await sheet.save({ damage: 4 })
assert.equal(hero.unconscious, false)
assert.equal(new Soldier(hero.toObject(), { strict: true }).prepared.length, 1)
await sheet.save({ unconscious: true })
assert.deepEqual(hero.prepared, [])
await sheet.save({ damage: 0, unconscious: false })
for (const damage of [4, 5]) {
  await sheet.save({ damage })
  await assert.rejects(sheet.test('weapon-sword', 'normal'), /Dying|Slain/)
}
await sheet.save({ damage: 3 })
await sheet.save({ injuries: ['Head', 'Right arm'] })
hero.updateSource({ unconscious: false })
await assert.rejects(sheet.test('shooting', 'normal'), /Head injury/)
await assert.rejects(
  (await board()).run({ ...hit, action: 'task', skill: 'shooting' }),
  /Head injury/,
)
hero.updateSource({ unconscious: true })
await sheet.save({ damage: 2 })
assert.deepEqual(hero.injuries, [])
assert.deepEqual(hero.injuryHistory, ['Head', 'Right arm'])
assert.equal(hero.unconscious, true)
assert.equal(hero.woundCount, 0)
await sheet.save({ unconscious: false, damage: 0 })
game.user = player
await sheet.save({}, { severity: 3, piercing: false })
assert.equal(hero.damage, 2)
assert.equal(hero.woundCount, 1)
await assert.rejects((await board()).run(hit), /available action/)
game.user = gm
foundry.documents.ChatMessage.create = (data) => {
  message = {
    ...data,
    author: game.user,
    rolls: data.rolls ?? [],
    whisper: [],
    getFlag(scope, key) {
      return this.flags?.[scope]?.[key]
    },
    update() {},
  }
  return message
}
await (await board()).run({ ...hit, action: 'skip' })
assert.equal((await board()).f.units.find((u) => u.id === 'hero').seenWounds, 1)
await (await board()).run('undo')
await assert.rejects((await board()).run(hit), /available action/)
await (await board()).run('restart')
assert.equal(hero.woundCount, 0)
assert.deepEqual(hero.injuryHistory, [])
// Fire and Cold use separate supplies. Verify player submission and the GM's recomputation.
const medic = game.actors.get('medic').system
const fire = caster.spells.find((sp) => sp.id === 'blast-fire')
const cold = { ...fire, id: 'blast-cold', name: 'Blast (Cold)', energy: 'Cold' }
medic.updateSource({ 'enlistment.spells': [...caster.spells, cold], spent: ['blast-fire'] })
const blast = { ...hit, pc: 'medic', distance: 6, action: 'wound', blastId: 'blast-cold' }
game.user = player
await (await board()).run(blast)
const proposal = message.getFlag('black-company', 'proposal')
assert.equal(proposal.m.blastId, 'blast-cold')
assert.match(message.content, /Blast \(Cold\)/)
assert.deepEqual(medic.spent, ['blast-fire'])
const approveLatest = async () => {
  game.user = gm
  const card = element()
  hooks.renderChatMessageHTML(message, card)
  await card.children[0].children[0].onclick()
}
// A feat trade between the player's Blast and approval invalidates the old choice.
medic.updateSource({ seasoned: true, serviceFeats: [] })
await assert.rejects(approveLatest(), /available action/)
assert.deepEqual(medic.spent, ['blast-fire'])
assert.equal(foe.damage, 0)
medic.updateSource({ seasoned: false })
await approveLatest()
assert.deepEqual(medic.spent, ['blast-fire', 'blast-cold'])
assert.equal(foe.damage, 2)
await (await board()).run('undo')
assert.deepEqual(medic.spent, ['blast-fire'])
assert.equal(foe.damage, 0)
// Cancel from the sheet while the combat is active, using the same GM review.
sheet.actor = game.actors.get('medic')
medic.updateSource({
  stress: 2,
  prepared: [{ id: fire.id, details: 'Test', focused: false }],
  focus: { id: 'resistance', details: 'Test' },
})
game.user = player
await sheet.magic({ action: 'cancel', id: fire.id, choices: request.choices })
assert.equal(medic.focus.id, 'resistance')
await approveLatest()
assert.equal(medic.focus.id, '')
assert.equal(medic.stress, 0)
assert.deepEqual(medic.prepared, [])
assert.equal((await board()).f.units.find((u) => u.id === 'medic').spent, true)
await assert.rejects(
  sheet.magic({ action: 'cancel', id: fire.id, choices: request.choices }),
  /soldier’s action/,
)
await (await board()).run('undo')
assert.equal(medic.stress, 2)
assert.equal(medic.focus.id, 'resistance')
assert.equal(medic.prepared[0].id, fire.id)
await (await board()).run('restart')
// A sheet spell is a single reviewed board action, including every target.
// Simulate a GM reload from the actual Actor schema before Undo.
const magicSheet = async () => (await sheet._renderHTML()).props.arcane
const actualCast = {
  action: 'cast',
  id: 'blast-fire',
  choices: { ...request.choices, spend: { area: 1 }, target: 'hero', exertion: true },
}
game.user = player
visibility = 'blind'
await assert.rejects((await magicSheet()).run(actualCast), /Public/)
visibility = 'public'
await (await magicSheet()).run(actualCast)
assert.equal(medic.damage, 0)
assert.equal(hero.damage, 0)
assert.equal(message.getFlag('black-company', 'casting').self, 'medic')
await approveLatest()
assert.equal(hero.damage, 1)
assert.equal(medic.damage, 1)
// The ready victim can still resolve the stun. Only the caster acted.
assert.equal((await board()).f.units.find((u) => u.id === 'hero').spent, false)
assert.equal((await board()).f.units.find((u) => u.id === 'medic').spent, true)
assert.deepEqual(medic.spent, ['blast-fire'])
await (await board()).run('undo')
assert.deepEqual(medic.spent, [])
assert.equal(medic.damage, 0)
assert.equal(hero.damage, 0)
// 0.13.2. One Dispel, two recipients, one Undo. A second casting by
// the same sorcerer must survive the original action and the restore.
{
  const before = medic.toObject()
  const { runnerImport } = await import('vite')
  const {
    module: { spells },
  } = await runnerImport(join(process.cwd(), 'src/rules/spells.ts'), { configFile: false })
  const dispel = spells.find((s) => s.id === 'dispel')
  const shared = {
    id: 'illusion',
    caster: 'Wick',
    source: 'foe',
    name: 'Illusion',
    casting: 'veil',
    duration: '1 round',
    seconds: 5,
    amount: 0,
    power: 0,
    details: '1 yd radius',
    item: '',
    note: '',
    muted: false,
    boosted: false,
    spend: {},
  }
  const other = { ...shared, casting: 'another' }
  const choices = {
    ...request.choices,
    ingredient: false,
    spend: {},
    target: 'hero',
    counterId: shared.casting,
  }
  medic.updateSource({
    'enlistment.spells': [...before.enlistment.spells, dispel],
    effects: [other],
    prepared: [
      {
        id: 'dispel',
        details: 'Prepared Dispel',
        focused: false,
        formula: JSON.stringify(choices),
      },
    ],
    stress: 1,
  })
  hero.updateSource({ effects: [shared] })
  foe.updateSource({ effects: [shared] })
  game.user = player
  await (await magicSheet()).run({ action: 'release', id: 'dispel', choices })
  await approveLatest()
  assert.deepEqual([hero.effects, foe.effects, medic.effects], [[], [], [other]])
  await (await board()).run('undo')
  assert.deepEqual([hero.effects, foe.effects, medic.effects], [[shared], [shared], [other]])
  assert.equal(medic.prepared[0].id, 'dispel')
  medic.updateSource(before)
  hero.updateSource({ effects: [] })
  foe.updateSource({ effects: [] })
}
// B10. Prepare at leisure, then release over 150 yards. GM review must use
// the player's decision and kept Luck roll, without a second Power test.
{
  const dialog = foundry.applications.api.DialogV2
  const original = dialog.confirm
  const token = tokens.get('foe')._source
  const oldX = token.x
  token.x = tokens.get('medic')._source.x + 150 * 60
  const choices = { ...request.choices, target: 'foe', time: 3, spend: { range: 4 } }
  const held = { id: fire.id, details: '200 yd', focused: false, formula: JSON.stringify(choices) }
  medic.updateSource({ prepared: [held], stress: 1, battleEdge: true })
  for (const risk of [false, true]) {
    let prompts = 0
    dialog.confirm = async (options) => {
      if (!options.window.title.includes('errancy')) return true
      assert.equal(game.user, player)
      assert.match(options.content, /Company victory/)
      prompts++
      return risk
    }
    game.user = player
    combatDie = 85
    await (await magicSheet()).run({ action: 'release', id: fire.id, choices })
    assert.equal(prompts, 1)
    assert.equal(
      message.getFlag('black-company', 'casting').rows.find((row) => row.step.kind === 'errancy')
        .value,
      risk,
    )
    assert.deepEqual(
      message.rolls.map((r) => r.formula),
      [risk ? '2d100' : '1d100'],
    )
    assert.match(message.content, /Miss by 15.0 yd/)
    assert.equal(medic.battleEdge, true)
    await approveLatest()
    assert.equal(prompts, 1)
    assert.equal(medic.battleEdge, false)
    assert.equal(medic.stress, Number(risk))
    assert.equal(medic.prepared.length, 0)
    await (await board()).run('undo')
    assert.equal(medic.battleEdge, true)
    assert.equal(medic.stress, 1)
    assert.equal(medic.prepared.length, 1)
  }
  medic.updateSource({ prepared: [], stress: 0, battleEdge: false })
  token.x = oldX
  dialog.confirm = original
  combatDie = 42
}
const ward = {
  action: 'cast',
  id: 'dampening-fire',
  choices: { ...request.choices, ingredient: false, spend: {}, target: 'foe' },
}
await (await magicSheet()).run(ward)
assert.equal(new Enemy(foe.toObject(), { strict: true }).effects[0].id, 'dampening-fire')
assert.equal(medic.focus.id, 'dampening-fire')
await (await board()).run('undo')
assert.deepEqual(foe.effects, [])
await (await magicSheet()).run({ ...ward, action: 'prepare' })
const held = new Soldier(medic.toObject(), { strict: true }).prepared[0]
assert.equal(JSON.parse(held.formula).target, 'foe')
assert.equal(held.absorbed, false)
await (await board()).run('restart')
// G7. Only the player chooses the two additional points. GM approval reuses
// the same dice, validates their cost, and commits one reversible action.
{
  const dialog = foundry.applications.api.DialogV2
  let prompts = 0
  dialog.prompt = async (options) => {
    prompts++
    assert.match(options.window.title, /kept 13/)
    const choice = options.content.match(/<option value="(\d+)">[^<+]*Maimed<\/option>/)
    assert.ok(choice, options.content)
    return options.ok.callback(null, { form: { elements: { extra: { value: choice[1] } } } })
  }
  medic.updateSource({ field: 'unstable' })
  combatDie = 13
  game.user = player
  const aim = { ...request.choices, spend: {}, target: 'foe' }
  visibility = 'blind'
  assert.equal(await sheet.magic({ ...actualCast, choices: aim }), false)
  assert.equal(prompts, 0)
  assert.deepEqual(medic.spent, [])
  visibility = 'public'
  await (await magicSheet()).run({ ...actualCast, choices: aim })
  assert.equal(prompts, 1)
  assert.equal(message.rolls.length, 1)
  const paid = message
    .getFlag('black-company', 'casting')
    .rows.find((row) => row.step.kind === 'bonus').value
  assert.deepEqual(paid, { damage: 2 })
  assert.equal(foe.damage, 0)
  assert.deepEqual(medic.spent, [])
  paid.damage = 3
  await assert.rejects(approveLatest(), /odd kept/)
  assert.equal(foe.damage, 0)
  paid.damage = 2
  await approveLatest()
  assert.equal(foe.damage, 3)
  assert.deepEqual(medic.spent, [fire.id])
  await assert.rejects(approveLatest(), /no longer current/)
  assert.equal(prompts, 1)
  await (await board()).run('undo')
  assert.equal(foe.damage, 0)
  assert.deepEqual(medic.spent, [])
  // Closing the allocation prompt saves the points for a table ruling
  // on this cast. It cannot silently drop the payment or roll again.
  game.user = player
  dialog.prompt = async () => null
  await (await magicSheet()).run({ ...actualCast, choices: aim })
  assert.deepEqual(
    message.getFlag('black-company', 'casting').rows.find((row) => row.step.kind === 'bonus').value,
    { other: 2 },
  )
  assert.equal(message.rolls.length, 1)
  await approveLatest()
  assert.equal(foe.damage, 1)
  assert.deepEqual(medic.spent, [fire.id])
  await (await board()).run('undo')
  assert.equal(foe.damage, 0)
  combatDie = 42
  delete dialog.prompt
  await (await board()).run('restart')
  const anchor = {
    id: fire.id,
    choices: { ...aim, spend: { anchor: 1 }, trigger: 'Gate' },
    condition: 'Gate',
    activation: 'condition',
    days: 1,
    permanent: true,
    later: 0,
    work: { required: 10, sessions: [{ helpers: ['Ash'], days: 2 }] },
  }
  medic.updateSource({ field: 'ordinary', anchors: [anchor] })
  const beforeOpening = medic.toObject()
  await assert.rejects(sheet.test('weapon-crossbow', 'normal'), /permanent anchors/)
  assert.deepEqual(medic.toObject(), beforeOpening)
  assert.deepEqual(new Soldier(medic.toObject(), { strict: true }).anchors[0].work, anchor.work)
  const order = {
    pc: 'medic',
    cast: { action: 'trigger', id: fire.id, index: 0, choices: { ...aim, distance: 1 } },
  }
  const state = async () => (await board()).f.units.find((u) => u.id === 'medic')
  await (await board()).run('anchor', order)
  assert.equal(foe.damage, 1)
  assert.equal((await state()).spent, false)
  assert.deepEqual((await state()).anchorReviews, [{ slot: 0, activated: true }])
  await assert.rejects((await board()).run('anchor', order), /already reviewed/)
  await (await board()).run('undo')
  assert.equal(foe.damage, 0)
  assert.equal((await state()).anchorReviews?.length ?? 0, 0)
  await (
    await board()
  ).run('anchor', { pc: 'medic', cast: { ...order.cast, action: 'skipTrigger' } })
  assert.deepEqual((await state()).anchorReviews, [{ slot: 0, activated: false }])
  for (const u of flags.skirmish.units) u.spent = true
  await (await board()).run('round')
  assert.equal((await state()).anchorReviews?.length ?? 0, 0)
  await (await board()).run('undo')
  await assert.rejects((await board()).run('anchor', order), /already reviewed/)
  await (await board()).run('restart')
  // Named item user, maker and fixed duration survive a strict model reload.
  const amulet = {
    ...anchor,
    activation: 'item',
    id: 'sense',
    permanent: false,
    choices: { ...aim, time: 3, spend: { duration: 1, anchor: 1 }, trigger: 'Wear' },
  }
  medic.updateSource({ anchors: [amulet], stress: 1 })
  await (
    await magicSheet()
  ).run({
    action: 'item',
    index: 0,
    id: 'sense',
    target: 'hero',
    choices: aim,
  })
  const wearer = new Soldier(hero.toObject(), { strict: true })
  assert.equal(wearer.effects[0].id, 'sense')
  assert.equal(wearer.effects[0].seconds, 5)
  assert.equal(wearer.stress, 1)
  assert.equal(medic.stress, 0)
  assert.equal(medic.anchors.length, 0)
  assert.equal(medic.effects.length, 0)
  assert.equal((await state()).spent, false)
  assert.equal((await board()).f.units.find((u) => u.id === 'hero').spent, true)
  await (await board()).run('undo')
  assert.equal(medic.anchors[0].id, 'sense')
  assert.equal(medic.stress, 1)
  assert.equal(hero.stress, 0)
  assert.equal(hero.effects.length, 0)
  medic.updateSource({ anchors: [], stress: 0 })
}
// A3. Guilt on a Broken sorcerer uses two dice and saves the Misery aftermath.
medic.updateSource({ stress: 4, guilt: true })
combatDie = 82
await (await magicSheet()).run({ action: 'guilt', id: '', amount: 0, choices: ward.choices })
assert.equal(medic.stress, 5)
assert.equal(medic.trauma, 'Misery')
assert.equal(medic.recovery, 'hour')
await (await board()).run('undo')
assert.equal(medic.stress, 4)
assert.equal(medic.guilt, true)
combatDie = 42
await (await board()).run('restart')
// A19. Replay and Undo restore the actual service record. A legacy encounter
// can only know the traits that existed before its first post-upgrade edit.
{
  const start = flags.initial
  assert.equal(JSON.parse(start).actors.medic.seasoned, false)
  const guilt = async () => {
    combatDie = 99
    await (await magicSheet()).run({ action: 'guilt', id: '', amount: 0, choices: ward.choices })
    combatDie = 42
    assert.equal(medic.stress, 2)
    assert.equal(medic.serviceFlaws.at(-1).name, 'Tainted')
  }
  await guilt()
  await (await board()).run('undo')
  assert.equal(medic.seasoned, false)
  assert.deepEqual(medic.serviceFlaws, [])
  await guilt()
  await (await board()).run('restart')
  assert.equal(medic.stress, 0)
  assert.equal(medic.seasoned, false)
  assert.deepEqual(medic.serviceFlaws, [])
  const old = JSON.parse(start)
  for (const key of ['seasoned', 'serviceFeats', 'serviceFlaws']) delete old.actors.medic[key]
  flags.initial = JSON.stringify(old)
  const existing = [{ name: 'One Eye', id: 'one-eye', choices: [], effect: 'Prior wound' }]
  medic.updateSource({ seasoned: true, serviceFeats: caster.feats, serviceFlaws: existing })
  await guilt()
  await (await board()).run('restart')
  assert.equal(medic.seasoned, true)
  assert.deepEqual(medic.serviceFlaws, existing)
  assert.deepEqual(medic.serviceFeats, caster.feats)
  flags.initial = start
  await (await board()).run('restart')
}
// 0.9.0. Share a single approach between independent sheets and the combat board.
{
  const saved = squadSettings.get('squad')
  const book = () => JSON.parse(squadSettings.get('squad'))
  const pending = (carry) =>
    squadSettings.set(
      'squad',
      JSON.stringify({ ...JSON.parse(saved), revision: book().revision + 1, carry }),
    )
  const actor = game.actors.get('hero')
  const previousSheet = actor.sheet
  const previousUpdate = actor.update
  const testSheet = new Sheet()
  testSheet.actor = actor
  testSheet.isEditable = true
  actor.sheet = testSheet
  const owner = actor.testUserPermission
  Object.assign(gm, { id: 'gm', name: 'GM' })
  Object.assign(player, { id: 'player', name: 'Player' })
  const other = { id: 'second', name: 'Scout', isGM: false }
  game.users = new core.utils.Collection([gm, player, other].map((u) => [u.id, u]))
  game.messages = new core.utils.Collection()
  actor.testUserPermission = (u) => u === player || u === other || u === gm
  const reviewButton = (msg) => {
    game.user = gm
    const card = element()
    hooks.renderChatMessageHTML(msg, card)
    return card.children[0]
  }
  hero.updateSource({ stress: 4, 'conditions.Exhausted': true, 'conditions.Sick': true })
  game.user = player
  for (const pick of ['normal', 'free', 'pay'])
    await assert.rejects(testSheet.test('power', pick), /mode|stress/)
  await assert.rejects(testSheet.test('power', 'normal', { ruling: 0 }), /GM/)
  await assert.rejects(testSheet.test('power', 'normal', { adjust: 4 }), /Edges/)
  game.user = gm
  await testSheet.test('power', 'normal', { ruling: 0 })
  assert.match(message.content, /GM ruling/)
  await (await board()).run('restart')
  pending(1)
  game.user = player
  await testSheet.test('luck', 'normal')
  assert.equal(book().carry, 1)
  visibility = 'self'
  await testSheet.test('lore', 'normal')
  assert.equal(book().carry, 1)
  visibility = 'public'
  await testSheet.test('lore', 'normal')
  const earlier = message
  assert.match(earlier.content, /Previous approach/)
  game.user = other
  await testSheet.test('lore', 'edge')
  const later = message
  assert.equal(later.rolls[0].formula, '2d100')
  assert.equal(book().carry, 1)
  const btn = reviewButton(later)
  const yes = foundry.applications.api.DialogV2.confirm
  foundry.applications.api.DialogV2.confirm = async () => false
  await btn.onclick()
  assert.equal(book().carry, 1)
  foundry.applications.api.DialogV2.confirm = yes
  failSquadSave = true
  await assert.rejects(btn.onclick(), /Squad save failed/)
  failSquadSave = false
  await btn.onclick()
  assert.equal(book().carry, 0)
  await assert.rejects(reviewButton(earlier).onclick(), /approach changed/)
  await (await board()).run('restart')
  pending(-1)
  const task = { ...hit, action: 'task', skill: 'lore', edge: false }
  await (await board()).run(task)
  assert.equal(message.rolls[0].formula, '2d100')
  assert.equal(book().carry, 0)
  const record = book()
  record.history.push('Later note')
  record.revision++
  squadSettings.set('squad', JSON.stringify(record))
  await (await board()).run('undo')
  assert.equal(book().carry, -1)
  assert.ok(book().history.includes('Later note'))
  const write = created.update
  created.update = async () => false
  await assert.rejects((await board()).run(task), /changed/)
  created.update = write
  assert.equal(book().carry, -1)
  await (await board()).run(task)
  pending(1)
  await assert.rejects((await board()).run('undo'), /superseded/)
  assert.equal(book().carry, 1)
  await (await board()).run('restart')
  // The same approach follows the group to the caster’s sheet.
  pending(-1)
  game.user = player
  await assert.rejects(
    (await magicSheet()).run({ ...actualCast, choices: { ...actualCast.choices, ruling: 0 } }),
    /GM/,
  )
  await (await magicSheet()).run(ward)
  await approveLatest()
  assert.equal(book().carry, -1)
  await (await board()).run('undo')
  game.user = player
  await (await magicSheet()).run(actualCast)
  assert.equal(message.rolls[0].formula, '2d100')
  assert.match(message.content, /Previous approach/)
  assert.equal(book().carry, -1)
  await approveLatest()
  assert.equal(book().carry, 0)
  await (await board()).run('undo')
  assert.equal(book().carry, -1)
  pending(1)
  const ask = { kind: 'stealth', pc: 'hero', edge: false, pay: false, adjust: 0, player: player.id }
  await (await board()).run('tactic', ask)
  const ref = (await board()).call.ref
  game.user = other
  await assert.rejects((await board()).run('rollTactic', ref), /ownership/)
  game.user = player
  assert.equal((await board()).call.ref, ref)
  combatDie = 11
  await (await board()).run('rollTactic', ref)
  combatDie = 42
  assert.equal(foe.retreated, false)
  assert.equal(book().carry, 1)
  game.messages.set('original', message)
  await assert.rejects((await board()).run('rollTactic', ref), /already/)
  const originalDice = message.rolls
  foundry.applications.api.DialogV2.confirm = async () => false
  await approveLatest()
  assert.equal(foe.retreated, false)
  assert.equal(book().carry, 1)
  foundry.applications.api.DialogV2.confirm = yes
  game.user = player
  assert.equal((await board()).call.rolled, true)
  await assert.rejects((await board()).run('rollTactic', ref), /already/)
  assert.deepEqual(message.rolls, originalDice)
  await approveLatest()
  assert.equal((await board()).f.opening, 'opposition routed')
  assert.equal(foe.retreated, true)
  assert.equal(book().carry, 0)
  await assert.rejects(approveLatest(), /Expired/)
  await (await board()).run('tactic', { ...ask, kind: 'pursue', foe: 'foe' })
  const pursue = (await board()).call.ref
  game.user = player
  await (await board()).run('rollTactic', pursue)
  await approveLatest()
  assert.equal(foe.retreated, false)
  await (await board()).run('undo')
  assert.equal(foe.retreated, true)
  await (await board()).run('restart')
  await (await board()).run('tactic', ask)
  const aborted = (await board()).call.ref
  await (await board()).run('cancelTactic', aborted)
  game.user = player
  await assert.rejects((await board()).run('rollTactic', aborted), /Expired/)
  game.user = gm
  hero.updateSource({ damage: 2, woundCount: 1, actionOwed: true })
  const u = flags.skirmish.units.find((u) => u.id === 'hero')
  Object.assign(u, { skip: true, fieldWound: true, seenWounds: 1 })
  await (await board()).run('served', 'hero')
  assert.equal(hero.actionOwed, false)
  await (await board()).run('undo')
  assert.equal(hero.actionOwed, true)
  await (await board()).run('owed', 'hero')
  await (await board()).run({ ...hit, action: 'skip' })
  assert.equal(hero.actionOwed, false)
  await (await board()).run('restart')
  assert.equal(hero.actionOwed, false)
  actor.sheet = previousSheet
  actor.update = previousUpdate
  actor.testUserPermission = owner
  squadSettings.set('squad', saved)
}
// A GM's opening roll, a reviewed restraint, and its release share the same undo record.
{
  const order = { kind: 'stealth', pc: 'hero', edge: false, pay: false, adjust: 0 }
  game.user = player
  await assert.rejects((await board()).run('tactic', order), /GM/)
  game.user = gm
  await (await board()).run('tactic', order)
  assert.equal((await board()).f.opening, 'company')
  assert.match(message.content, /ambush/)
  await assert.rejects((await board()).run('tactic', order), /before the first/)
  await (await board()).run('undo')
  assert.equal((await board()).f.opening, '')
  game.user = player
  await (await board()).run({ ...hit, action: 'restrain' })
  const held = async () => (await board()).f.units.find((u) => u.id === 'foe').heldBy
  assert.equal(await held(), undefined)
  await approveLatest()
  assert.equal(await held(), 'hero')
  await (await board()).run('release', 'foe')
  assert.equal(await held(), undefined)
  await (await board()).run('undo')
  assert.equal(await held(), 'hero')
  await (await board()).run('restart')
  assert.equal(await held(), undefined)
  const mounted = foe.profile
  foe.updateSource({ profile: 'knight' })
  hero.updateSource({ stock: [{ id: 'halberd', name: 'Halberd', lb: 6, quantity: 1 }] })
  const unhorsed = async () => (await board()).f.units.find((u) => u.id === 'foe').unhorsed
  await (await board()).run({ ...hit, action: 'weapon-halberd', hook: true })
  assert.equal(await unhorsed(), true)
  await (await board()).run('undo')
  assert.ok(!(await unhorsed()))
  foe.updateSource({ profile: mounted })
  hero.updateSource({
    armourId: 'full-plate',
    worn: true,
    stock: [
      { id: 'full-plate', name: 'Full plate', lb: 60, quantity: 1 },
      { id: 'arbalest', name: 'Arbalest', lb: 9, quantity: 1 },
      { id: 'bolts', name: 'Bolts', lb: 0.1, quantity: 6 },
    ],
  })
  assert.equal(new Soldier(hero.toObject(), { strict: true }).armourId, 'full-plate')
  await (await board()).run({ ...hit, action: 'weapon-arbalest' })
  assert.equal(hero.stock.find((i) => i.id === 'bolts').quantity, 5)
  assert.equal((await board()).f.units.find((u) => u.id === 'hero').loads.arbalest, 3)
  await (await board()).run('undo')
  assert.equal(hero.stock.find((i) => i.id === 'bolts').quantity, 6)
  await (await board()).run('restart')
  assert.equal(hero.armourId, '')
  assert.equal(hero.stock.length, 0)
  foe.updateSource({ retreated: true })
  await (await board()).run('tactic', { ...order, kind: 'pursue', foe: 'foe' })
  assert.equal(foe.retreated, false)
  await (await board()).run('undo')
  assert.equal(foe.retreated, true)
  await (await board()).run('restart')
}
await (await board()).run('war', { kind: 'configure', training: 0, support: 0, outnumbered: false })
assert.equal((await board()).f.war.wins, 0)
{
  const support = { kind: 'back', id: 'medic', spell: 'sense', description: 'Watch the flank' }
  const caster = flags.skirmish.units.find((u) => u.id === 'medic')
  medic.updateSource({ prepared: [{ id: 'sense', details: 'Test', focused: true }] })
  caster.heldBy = 'foe'
  caster.careful = caster.nimble = true
  const defence = async () => {
    const u = (await board()).f.units.find((x) => x.id === 'medic')
    return [u.careful, u.nimble]
  }
  await assert.rejects((await board()).run('war', support), /ready sorcerer/)
  assert.equal(medic.prepared.length, 1)
  assert.equal(medic.stress, 0)
  assert.equal((await board()).f.war.caster, '')
  assert.deepEqual(await defence(), [true, true])
  delete caster.heldBy
  await (await board()).run('war', support)
  assert.equal((await board()).f.war.caster, 'medic')
  assert.deepEqual(await defence(), [false, false])
  await (await board()).run('undo')
  assert.deepEqual(await defence(), [true, true])
  assert.equal(medic.prepared.length, 1)
  medic.updateSource({ prepared: [] })
}
await (await board()).run('Victory')
await (await board()).run('war', { kind: 'roll' })
assert.equal((await board()).f.war.wins, 1)
assert.equal(hero.battleEdge, true)
await (await board()).run('war', { kind: 'final' })
assert.equal((await board()).f.war.final.won, true)
await (await board()).run('undo')
assert.equal((await board()).f.war.final, null)
await (await board()).run('restart')
assert.equal((await board()).f.war, null)
assert.equal(hero.battleEdge, false)
await (await board()).run('siege', { kind: 'build', name: 'Keep', material: 2, barrier: 3 })
assert.equal((await board()).f.site.name, 'Keep')
await (await board()).run('undo')
assert.equal((await board()).f.site, null)
// A single order can request dice from several players. Reopening the board must
// retain accepted rolls without applying any half-completed round or siege day.
{
  const second = game.users.get('second')
  const a = game.actors.get('hero'),
    b = game.actors.get('medic')
  const permissions = [a.testUserPermission, b.testUserPermission]
  a.testUserPermission = (u) => u === player || u === gm
  b.testUserPermission = (u) => u === second || u === gm
  // 0.13.0. Three identities, persisted message flags and the built sheet/chat hooks.
  {
    const create = foundry.documents.ChatMessage.create,
      lookup = globalThis.fromUuid
    const before = medic.toObject(),
      originalHero = hero.toObject()
    const { runnerImport } = await import('vite')
    const {
      module: { spells },
    } = await runnerImport(join(process.cwd(), 'src/rules/spells.ts'), { configFile: false })
    const flame = spells.find((x) => x.id === 'fire-talent')
    const ignite = {
      id: flame.id,
      action: 'cast',
      choices: { ...request.choices, ingredient: false, spend: {}, target: 'hero', note: 'Ignite' },
    }
    const prepare = () => {
      medic.updateSource({
        'enlistment.spells': [...before.enlistment.spells, flame],
        field: 'ordinary',
        stress: 0,
      })
      hero.updateSource({
        worn: false,
        seasoned: true,
        serviceFeats: [{ name: 'Stubborn', id: 'stubborn', choices: [], effect: '' }],
      })
    }
    prepare()
    globalThis.fromUuid = async (key) => game.actors.get(key)
    foundry.documents.ChatMessage.create = (data) => {
      const msg = create({ ...data, flags: JSON.parse(JSON.stringify(data.flags ?? {})) })
      msg.id = foundry.utils.randomID()
      msg.whisper = data.whisper ?? []
      msg.update = async (change) => {
        msg.content = change.content
        for (const key of Object.keys(change))
          if (key.includes('.-=')) delete msg.flags['black-company'][key.split('.-=')[1]]
        return msg
      }
      game.messages.set(msg.id, msg)
      return msg
    }
    const buttons = (msg) => {
      const card = element()
      hooks.renderChatMessageHTML(msg, card)
      return card.children
    }
    const respond = async (who, die, decline = false) => {
      const ask = message
      assert.equal(ask.getFlag('black-company', 'spellAsk').step.player, who.id)
      game.user = who
      combatDie = die
      const clicks = buttons(ask)
      await clicks[Number(decline)].onclick()
      assert.equal(message.author, who)
      await assert.rejects(clicks[0].onclick(), /Expired/)
      return message
    }
    const startCast = async () => {
      game.user = second
      combatDie = 23
      await (await magicSheet()).run(ignite)
      assert.equal(message.author, second)
      assert.equal(message.getFlag('black-company', 'casting').rows.length, 0)
      await approveLatest()
      assert.equal(hero.damage, 0)
    }
    // 0.14.0 · sustained fire, a fixed exemption and the target owner's Snag.
    {
      const formula = {
        ...ignite.choices,
        spend: { duration: 1, exempt: 1 },
        note: 'Shape or extinguish',
        exemptions: { actors: ['medic'] },
      }
      const stored = {
        id: flame.id,
        details: 'Fire Talent',
        formula: JSON.stringify(formula),
        focused: true,
      }
      medic.updateSource({ prepared: [stored], stress: 1 })
      hero.updateSource({ 'conditions.Overencumbered': true })
      game.user = second
      await (await magicSheet()).run({ ...ignite, action: 'release' })
      await approveLatest()
      assert.equal(medic.focus.id, flame.id)
      assert.equal(medic.effects.length, 0)
      assert.equal(hero.effects[0].id, flame.id)
      for (const u of flags.skirmish.units) u.spent = true
      await (await board()).run('round')
      const active = new Soldier(medic.toObject(), { strict: true })
      assert.equal(JSON.parse(active.fireFocus).exemptions.actors[0], 'medic')
      const saved = hero.toObject()
      game.user = second
      await (await magicSheet()).run({ ...ignite, action: 'sustain' })
      await approveLatest()
      assert.equal(message.getFlag('black-company', 'spellAsk').step.kind, 'pay')
      await respond(player, 24)
      await approveLatest()
      assert.equal(message.getFlag('black-company', 'spellAsk').step.formula, '1d100')
      assert.equal(hero.stress, 0)
      await respond(player, 24)
      await approveLatest()
      assert.equal(hero.stress, 1)
      assert.equal(hero.damage, 1)
      assert.equal(medic.damage, 0)
      assert.equal(medic.fireFocus, active.fireFocus)
      await (await board()).run('undo')
      assert.deepEqual(hero.toObject(), saved)
      assert.deepEqual(medic.toObject(), active.toObject())
      await (await board()).run('restart')
      medic.updateSource(before)
      hero.updateSource(originalHero)
      prepare()
    }
    await startCast()
    const declinedReply = await respond(player, 84, true)
    await approveLatest()
    assert.equal(declinedReply.getFlag('black-company', 'spellReply'), undefined)
    assert.equal(buttons(declinedReply).length, 0)
    assert.equal((await board()).f.units.find((x) => x.id === 'medic').spent, false)
    await startCast()
    const reply = await respond(player, 84)
    const x = tokens.get('hero')._source
    x.x += 60
    await assert.rejects(approveLatest(), /changed/)
    x.x -= 60
    a.testUserPermission = (u) => u === gm
    await assert.rejects(approveLatest(), /ownership/)
    a.testUserPermission = (u) => u === player || u === gm
    await approveLatest()
    assert.equal(buttons(reply).length, 0)
    assert.equal(message.getFlag('black-company', 'spellAsk').step.kind, 'retry')
    await respond(player, 84)
    await approveLatest()
    assert.equal(hero.stress, 0)
    await respond(player, 24)
    await approveLatest()
    assert.equal(hero.damage, 0)
    await respond(second, 11)
    await approveLatest()
    assert.equal(hero.damage, 1)
    assert.equal(hero.stress, 1)
    assert.equal(hero.skills.agility.advancement, true)
    assert.equal((await board()).f.units.find((x) => x.id === 'medic').spent, true)
    await (await board()).run('undo')
    assert.equal(hero.damage, 0)
    assert.equal(hero.stress, 0)
    const anchor = {
      id: ignite.id,
      choices: { ...ignite.choices, time: 1, spend: { anchor: 1 }, trigger: 'Door opens' },
      power: 1,
      condition: 'Door opens',
      activation: 'condition',
      days: 1,
      permanent: true,
      later: 0,
    }
    medic.updateSource({ anchors: [anchor] })
    const order = {
      pc: 'medic',
      cast: { ...ignite, action: 'trigger', index: 0, choices: { ...ignite.choices, distance: 1 } },
    }
    await assert.rejects((await board()).run(hit), /permanent anchors/)
    await (await board()).run('anchor', order)
    await respond(player, 24)
    await approveLatest()
    await respond(second, 11)
    await approveLatest()
    assert.equal(hero.damage, 1)
    await (await board()).run('undo')
    assert.equal(hero.damage, 0)
    assert.equal(
      (await board()).f.units.find((x) => x.id === 'medic').anchorReviews?.length ?? 0,
      0,
    )
    medic.updateSource(before)
    hero.updateSource(originalHero)
    foundry.documents.ChatMessage.create = create
    globalThis.fromUuid = lookup
    combatDie = 42
    await (await board()).run('restart')
  }
  const people = { rollers: { hero: player.id, medic: second.id }, affected: 'hero' }
  const supply = async (user, die) => {
    const call = (await board()).call
    assert.equal(call.player, user.name)
    game.user = user
    combatDie = die
    await (await board()).run('rollTactic', call.ref)
    game.messages.set(call.ref, message)
    await assert.rejects((await board()).run('rollTactic', call.ref), /already/)
    game.user = gm
    return message
  }
  await (await board()).run('siege', { kind: 'build', name: 'Gate', material: 1, barrier: 3 })
  // B9. A wound acquired before GM review invalidates the earlier dodge.
  const avoid = { ...people, kind: 'avoid', id: 'hero', size: 0 }
  // The original failure, optional retry and new result are separate player
  // responses. The initial failed Dodge must not apply a lethal hit.
  {
    const old = hero.toObject()
    hero.updateSource({
      seasoned: true,
      serviceFeats: [{ name: 'Stubborn', id: 'stubborn', effect: '', choices: [] }],
    })
    await (await board()).run('siege', avoid)
    await supply(player, 84)
    await approveLatest()
    assert.match((await board()).call.kind, /Retry/)
    assert.equal(hero.damage, 0)
    const choice = await supply(player, 84)
    assert.equal(choice.rolls.length, 0)
    await approveLatest()
    assert.match((await board()).call.kind, /Stubborn/)
    assert.equal(hero.stress, 0)
    await supply(player, 24)
    await approveLatest()
    assert.equal(hero.damage, 0)
    assert.equal(hero.stress, 1)
    assert.equal(hero.skills.agility.advancement, true)
    await (await board()).run('undo')
    hero.updateSource(old)
  }
  await (await board()).run('siege', avoid)
  const dodgeRef = (await board()).call.ref
  await supply(player, 13)
  hero.updateSource({ damage: 3, injuries: ['Left leg'] })
  await assert.rejects(approveLatest(), /roll changed|Expired/)
  assert.equal(hero.damage, 3)
  await (await board()).run('cancelTactic', dodgeRef)
  await (await board()).run('siege', avoid)
  assert.equal(hero.damage, 5)
  assert.match(message.content, /Injury prevents dodging/)
  await (await board()).run('undo')
  assert.equal(hero.damage, 3)
  hero.updateSource({ damage: 0, injuries: [] })
  const fire = {
    ...people,
    kind: 'fire',
    id: 'medic',
    crew: 'soldier',
    engine: 1,
    day: 1,
    advance: ['hero', 'medic'],
  }
  const startDays = [hero.days, medic.days]
  await assert.rejects((await board()).run('siege', fire), /full day/)
  await (await board()).run('siege', { ...fire, fullDay: true })
  const ref = (await board()).call.ref
  game.user = player
  await assert.rejects((await board()).run('rollTactic', ref), /ownership/)
  game.user = gm
  const bomb = await supply(second, 13)
  assert.deepEqual([hero.days, medic.days], startDays)
  b.testUserPermission = () => false
  await assert.rejects(approveLatest(), /ownership/)
  b.testUserPermission = (u) => u === second || u === gm
  const formula = bomb.rolls[0].formula
  bomb.rolls[0].formula = '1d10'
  await assert.rejects(approveLatest(), /dice/)
  bomb.rolls[0].formula = formula
  await approveLatest()
  assert.equal((await board()).f.site.day, 1)
  assert.equal((await board()).f.site.weak, true)
  assert.deepEqual(
    [hero.days, medic.days],
    startDays.map((x) => x + 1),
  )
  await assert.rejects(approveLatest(), /Expired/)
  await (await board()).run('undo')
  assert.equal((await board()).f.site.day, 0)
  assert.deepEqual([hero.days, medic.days], startDays)
  await (await board()).run('siege', { kind: 'build', name: 'Tower', material: 2, barrier: 0 })
  assert.equal((await board()).f.site.others[0].name, 'Gate')
  await (await board()).run('siege', { kind: 'select', name: 'Gate' })
  assert.equal((await board()).f.site.name, 'Gate')
  await (await board()).run('undo')
  assert.equal((await board()).f.site.name, 'Tower')
  await (await board()).run('restart')
  assert.equal((await board()).f.site, null)
  await (
    await board()
  ).run('war', { kind: 'configure', training: 0, support: 0, outnumbered: false })
  hero.updateSource({ damage: 4 })
  medic.updateSource({ damage: 4 })
  await (
    await board()
  ).run('war', { ...people, kind: 'roll', captureRisk: { hero: true, medic: true } })
  const original = await supply(player, 21)
  await approveLatest()
  assert.match((await board()).call.kind, /capture/)
  assert.equal((await board()).f.war.wins, 0)
  message = original
  await assert.rejects(approveLatest(), /Expired/)
  const save = await supply(player, 82)
  assert.equal(save.rolls[0].formula, '2d100')
  await approveLatest()
  assert.equal((await board()).f.war.captures.length, 0)
  assert.equal(hero.stress, 0)
  await supply(second, 32)
  await approveLatest()
  const state = (await board()).f.war
  assert.equal(state.wins, 1)
  assert.deepEqual(state.captures, [
    { id: 'hero', escaped: false },
    { id: 'medic', escaped: true },
  ])
  assert.equal(hero.stress, 1)
  assert.equal((await board()).call, undefined)
  await assert.rejects(approveLatest(), /Expired/)
  await (await board()).run('war', { ...people, kind: 'final' })
  await supply(player, 85)
  await approveLatest()
  assert.match((await board()).call.kind, /defeat/)
  const reason = await supply(player, 3)
  assert.equal(reason.rolls[0].formula, '1d10')
  await approveLatest()
  assert.equal((await board()).f.war.final.reason, 'Enemy reinforcements')
  await (await board()).run('restart')
  assert.equal(hero.stress, 0)
  combatDie = 42
  ;[a.testUserPermission, b.testUserPermission] = permissions
}
// A17. The GM's round action rolls personal capture separately and Undo restores both results.
{
  hero.updateSource({
    damage: 4,
    seasoned: true,
    serviceFeats: [{ name: 'Lucky', id: 'lucky', effect: 'Luck Edge', choices: [] }],
  })
  await (
    await board()
  ).run('war', { kind: 'configure', training: 0, support: 0, outnumbered: false })
  await (await board()).run('Victory')
  combatDie = 81
  await (await board()).run('war', { kind: 'roll', captureRisk: { hero: true } })
  assert.equal(hero.stress, 1)
  assert.equal((await board()).f.war.captures[0].escaped, false)
  await (await board()).run('undo')
  assert.equal(hero.stress, 0)
  assert.deepEqual((await board()).f.war.captures, [])
  await (await board()).run('war', { kind: 'roll', captureRisk: { hero: false } })
  assert.equal(hero.stress, 0)
  combatDie = 42
  await (await board()).run('restart')
}
// A14. An impact belongs to the chosen NPC. Undo restores that token's damage.
{
  const original = foe.profile
  foe.updateSource({ profile: 'elephant' })
  await (await board()).run('siege', { kind: 'build', name: 'Gate', material: 0, barrier: 0 })
  await (await board()).run('siege', { kind: 'avoid', id: 'foe', size: 2, avoidance: 'hit' })
  assert.equal(foe.damage, 3)
  assert.equal(hero.damage, 0)
  await (await board()).run('undo')
  assert.equal(foe.damage, 0)
  foe.updateSource({ profile: original })
  await (await board()).run('restart')
}
// GM review must use the same net Snags and the same die count as the player.
hero.updateSource({
  'conditions.Sick': true,
  'conditions.Exhausted': true,
  'conditions.Overencumbered': true,
})
for (const pc of ['hero', 'medic']) await (await board()).run('ready', pc)
await assert.rejects((await board()).run('finish'), /remaining attacks/)
foe.updateSource({ exhausted: true })
await assert.rejects(
  (await board()).run({ ...hit, action: 'defend', stance: 'called' }),
  /existing Snag/,
)
foe.updateSource({ exhausted: false })
game.user = player
await (await board()).run({ ...hit, action: 'defend', pay: true })
assert.equal(message.rolls[0].formula, '1d100')
assert.equal(hero.stress, 0)
await approveLatest()
assert.equal(hero.stress, 1)
await (await board()).run('undo')
assert.equal(hero.stress, 0)
flags.skirmish.guards = 0
await (await board()).run('finish')
assert.equal((await board()).f.units.find((u) => u.id === 'foe').spent, true)
await (await board()).run('undo')
assert.equal((await board()).f.units.find((u) => u.id === 'foe').spent, false)
await (await board()).run('restart')
// The built system debits the live actor once per shot and resets it on Undo and Replay.
const bolt = { ...hit, pc: 'medic', distance: 6, action: 'weapon-crossbow' }
const bolts = () => medic.stock.find((i) => i.id === 'bolts')?.quantity ?? 20
// B7. A shot by a different actor ends guidance. Undo restores both ends.
{
  const force = {
    id: 'force',
    source: 'foe',
    item: 'bolts',
    duration: 'Concentration',
    rangeYards: 10,
  }
  foe.updateSource({ magicFocus: 'force' })
  medic.updateSource({ effects: [force] })
  await (await board()).run(bolt)
  assert.equal(bolts(), 19)
  assert.deepEqual(medic.effects, [])
  assert.equal(foe.magicFocus, '')
  await (await board()).run('undo')
  assert.equal(bolts(), 20)
  assert.equal(medic.effects[0].rangeYards, 10)
  assert.equal(foe.magicFocus, 'force')
  // On the standalone sheet the active GM reconciles the linked caster after the save.
  game.user = { ...gm, isActiveGM: true }
  sheet.actor.getActiveTokens = () => []
  hooks.updateActor(sheet.actor, { system: { effects: [force] } }, { companyAction: true })
  const caster = game.actors.get('foe')
  const save = caster.update
  caster.update = async (patch) => foe.updateSource(core.utils.expandObject(patch).system)
  sheet.actor.update = (patch) => {
    const system = medic.updateSource(core.utils.expandObject(patch).system)
    hooks.updateActor(sheet.actor, { system }, {})
    return true
  }
  await assert.rejects(
    sheet.test('weapon-crossbow', 'edge', { forceInRange: true }),
    /encounter board/,
  )
  assert.equal(bolts(), 20)
  game.combat = null
  await sheet.test('weapon-crossbow', 'edge', { forceInRange: true })
  game.combat = created
  assert.equal(message.rolls[0].formula, '2d100')
  assert.equal(bolts(), 19)
  assert.deepEqual(medic.effects, [])
  assert.equal(foe.magicFocus, '')
  caster.update = save
  game.user = gm
  await (await board()).run('restart')
}
// B11. Private rolls and a cancelled message leave the victory Edge and supplies intact.
{
  const refill = { action: 'scrounge', id: 'blast-fire', choices: { mode: 'edge' } }
  medic.updateSource({ battleEdge: true, spent: [refill.id] })
  visibility = 'self'
  await sheet.magic(refill)
  assert.equal(message.rolls[0].formula, '2d100')
  visibility = 'public'
  const send = foundry.dice.Roll.prototype.toMessage
  foundry.dice.Roll.prototype.toMessage = () => null
  await assert.rejects(sheet.magic(refill), /No chat message/)
  foundry.dice.Roll.prototype.toMessage = send
  assert.equal(medic.battleEdge, true)
  assert.deepEqual(medic.spent, [refill.id])
  await sheet.magic(refill)
  assert.equal(message.rolls[0].formula, '2d100')
  assert.equal(medic.battleEdge, false)
  assert.deepEqual(medic.spent, [])
  await (await board()).run('restart')
}
// A4 and A15. Exercise the bundled inventory patch, sheet save, round and Undo.
{
  const keen = { id: 'keenness', source: 'medic', duration: '1 round', seconds: 5, amount: 1 }
  medic.updateSource({ effects: [{ ...keen, item: 'bolts' }] })
  await (await board()).run(bolt)
  assert.equal(bolts(), 19)
  assert.deepEqual(medic.effects, [])
  await (await board()).run('undo')
  assert.equal(bolts(), 20)
  assert.equal(medic.effects[0].item, 'bolts')
  sheet.actor.update = (patch) => {
    medic.updateSource(core.utils.expandObject(patch).system)
    return true
  }
  combatDie = 82
  await assert.rejects(sheet.test('weapon-crossbow', 'normal'), /encounter board/)
  assert.equal(bolts(), 20)
  game.combat = null
  await sheet.test('weapon-crossbow', 'normal')
  game.combat = created
  combatDie = 42
  assert.equal(bolts(), 19)
  assert.deepEqual(medic.effects, [])
  await (await board()).run('restart')
  medic.updateSource({
    effects: [{ ...keen, item: 'spear-2h' }],
    stock: [{ id: 'spear', name: 'Spear', quantity: 1, lb: 6 }],
  })
  for (const u of flags.skirmish.units) u.spent = true
  await (await board()).run('round')
  assert.equal(medic.stock[0].quantity, 0)
  assert.deepEqual(medic.effects, [])
  await (await board()).run('undo')
  assert.equal(medic.stock[0].quantity, 1)
  assert.equal(medic.effects[0].item, 'spear-2h')
  await (await board()).run('restart')
}
await (await board()).run(bolt)
assert.equal(bolts(), 19)
assert.equal(
  new Soldier(medic.toObject(), { strict: true }).stock.find((i) => i.id === 'bolts').quantity,
  19,
)
await (await board()).run('undo')
assert.equal(bolts(), 20)
await (await board()).run(bolt)
await (await board()).run('restart')
assert.equal(bolts(), 20)
// The same system must run with no samples, different token/actor IDs,
// a civilian, a reinforcement and two tokens sharing a single base NPC.
const squad = new core.utils.Collection()
const scout = new Soldier(
  {
    enlistment: {
      ...enlistment,
      nickname: 'Ash',
      feats: [{ id: 'stubborn', name: 'Stubborn', effect: 'Retry', choices: [] }],
    },
    skills: structuredClone(enlistment.skills),
  },
  { strict: true },
)
game.actors.set('ash', { ...game.actors.get('hero'), id: 'ash', name: 'Ash', system: scout })
const sentry = new Enemy({ profile: 'guard' }, { strict: true })
game.actors.set('guard', { id: 'guard', name: 'Guard', type: 'npc', system: sentry })
for (const [number, k] of ['first', 'left', 'right', 'bystander', 'reserve'].entries()) {
  const a = game.actors.get(k === 'first' ? 'ash' : 'guard')
  squad.set(k, {
    ...tokens.get('hero'),
    name: a.name,
    actorId: a.id,
    actor: a,
    id: k,
    disposition: k === 'first' ? 1 : -1,
    _source: { x: number * 60, y: 0 },
  })
}
canvas.scene = {
  ...canvas.scene,
  id: 'mine',
  name: 'Mine',
  tokens: squad,
  updateEmbeddedDocuments(type, rows) {
    for (const row of rows) {
      const token = squad.get(row._id)
      if (row.actorLink === false) {
        const local = new Enemy(token.actor.system.toObject(), { strict: true })
        token.actor = {
          ...token.actor,
          system: local,
          update: async (patch) => {
            const delta = local.updateSource(core.utils.expandObject(patch).system)
            return Object.keys(delta).length ? local : undefined
          },
        }
        token.actorLink = false
      }
      if ('x' in row) Object.assign(token._source, { x: row.x, y: row.y })
    }
  },
}
await tracker._onCombatCreate()
const form = (await ordersPanel._renderHTML()).props
const options = {
  roles: {
    first: 'company',
    left: 'opposition',
    right: 'opposition',
    bystander: 'exclude',
    reserve: 'neutral',
  },
  objective: { name: 'Rescue the miners', detail: 'Find the key', rule: 'progress', result: '' },
  goal: 3,
}
await assert.rejects(form.save(options), /independent/)
assert.equal(squad.get('left').actorLink, true)
await form.save({ ...options, unlink: true })
game.combat = created
assert.equal(created.combatants.size, 4)
assert.equal((await board()).distances['first:right'], 2)
assert.equal((await board()).r.names.right, 'Guard · 2')
assert.equal(squad.get('bystander').actorLink, true)
const stab = { ...hit, pc: 'first', foe: 'right', distance: 2 }
const rolls = [92, 24]
foundry.dice.Roll = class {
  constructor(formula) {
    this.formula = formula
  }
  evaluate() {
    this.dice = [{ results: [{ result: rolls.shift() }] }]
    return this
  }
}
game.user = player
await (await board()).run(stab)
assert.equal(message.rolls.length, 2)
assert.equal(message.getFlag('black-company', 'proposal').m.foe, 'right')
assert.match(message.content, /Stubborn/)
assert.equal(scout.stress, 0)
assert.equal(squad.get('right').actor.system.damage, 0)
// Exercise the active GM hook with the same two-die Stubborn proposal.
// No review from another author, stale revision, concealed enemy or wrong speaker.
{
  const ask = message.getFlag('black-company', 'proposal')
  assert.equal(squadSettings.get('autoApplyAttacks'), false)
  assert.equal(ask.automatic, false)
  const receive = (userId = player.id) => hooks.createChatMessage(message, {}, userId)
  game.user = { ...gm, isActiveGM: true }
  message.speaker = { token: 'first', scene: canvas.scene.id }
  squadSettings.set('autoApplyAttacks', true)
  await receive()
  ask.automatic = true
  await receive('other')
  game.user = gm
  await receive()
  game.user = { ...gm, isActiveGM: true }
  squad.get('right').hidden = true
  await receive()
  squad.get('right').hidden = false
  message.speaker.token = 'left'
  await receive()
  message.speaker.token = 'first'
  ask.revision--
  await assert.rejects(receive(), /Expired/)
  ask.revision++
  // A player-supplied automatic flag cannot skip review of an adjusted attack.
  ask.m.adjust = 1
  await receive()
  assert.equal(squad.get('right').actor.system.damage, 0)
  ask.m.adjust = 0
  const summary = ask.summary
  ask.summary = 'altered'
  await assert.rejects(receive(), /action has changed/)
  ask.summary = summary
  squadSettings.set('autoApplyAttacks', false)
  await receive()
  assert.equal(squad.get('right').actor.system.damage, 0)
  assert.equal(scout.stress, 0)
}
await approveLatest()
assert.equal(scout.stress, 1)
assert.equal(squad.get('right').actor.system.damage, 2)
assert.equal(squad.get('left').actor.system.damage, 0)
assert.equal(sentry.damage, 0)
assert.equal(created.combatants.get('right').defeated, true)
assert.equal(created.combatants.get('left').defeated, false)
assert.equal((await board()).f.hits, 0)
await (await board()).run('undo')
assert.equal(scout.stress, 0)
assert.equal(squad.get('right').actor.system.damage, 0)
assert.equal(created.combatants.get('right').defeated, false)
await (await board()).run('award')
await (await board()).run('Abandoned')
assert.equal((await board()).f.objective.result, 'Abandoned')
await (await board()).run('undo')
assert.equal((await board()).f.objective.result, '')
created.createEmbeddedDocuments = async (type, entries) =>
  entries.map((c) => {
    assert.equal(type, 'Combatant')
    const doc = { ...c, id: c.tokenId, token: squad.get(c.tokenId) }
    created.combatants.set(c.tokenId, doc)
    return doc
  })
// A wounded reinforcement must lose only the outstanding action, including after a reload.
const relief = new Soldier(
  { ...scout.toObject(), damage: 2, woundCount: 1, actionOwed: true },
  { strict: true },
)
const newcomer = { ...game.actors.get('ash'), id: 'relief', name: 'Relief', system: relief }
game.actors.set('relief', newcomer)
squad.set('relief', {
  ...squad.get('first'),
  actor: newcomer,
  id: 'relief',
  actorId: 'relief',
  name: 'Relief',
})
squad.set('late', {
  ...squad.get('left'),
  id: 'late',
  name: 'Reinforcement',
  actor: game.actors.get('guard'),
  actorLink: true,
})
await (await board()).run('goal')
const change = (await ordersPanel._renderHTML()).props
await change.save({
  ...options,
  roles: { ...options.roles, reserve: 'company', late: 'opposition', relief: 'company' },
  unlink: true,
})
assert.equal(created.combatants.size, 6)
assert.equal((await board()).f.units.find((u) => u.id === 'relief').fieldWound, true)
await (await board()).run('served', 'relief')
assert.equal(new Soldier(relief.toObject(), { strict: true }).actionOwed, false)
await (await board()).run('undo')
assert.equal(relief.actionOwed, true)
assert.equal((await board()).f.hits, 1)
assert.equal((await board()).f.units.find((u) => u.id === 'late').side, 'opposition')
await (await board()).run('momentum', 'opposition')
assert.equal((await board()).f.otherMomentum, true)
assert.equal((await board()).f.momentum, false)
await (await board()).run('momentum', 'company')
assert.equal((await board()).f.momentum, true)
await (await board()).run('restart')
assert.equal((await board()).f.otherMomentum, false)
assert.equal((await board()).f.momentum, false)
assert.equal((await board()).f.alliedGuards, -1)
assert.equal((await board()).f.objective.name, 'Rescue the miners')
assert.equal((await board()).f.units.find((u) => u.id === 'late').side, 'reserve')
assert.equal((await board()).f.units.find((u) => u.id === 'reserve').side, 'neutral')
assert.equal((await board()).f.hits, 0)
assert.equal((await board()).f.units.find((u) => u.id === 'relief').fieldWound, true)
assert.equal(relief.actionOwed, true)
// Campaign actions run outside the second encounter. The medic rolls for a
// different owner. Private treatment stays manual, public treatment needs the GM.
sheet.actor = game.actors.get('hero')
const remote = game.actors.get('medic')
remote.isOwner = false
remote.testUserPermission = (_user, level) => level === 'OBSERVER'
medic.updateSource({ damage: 4, infection: true, stress: 1 })
const session = async () => (await sheet._renderHTML()).props.campaign
const treatment = {
  type: 'field',
  roller: 'hero',
  move: { kind: 'aid', target: 'medic', participants: ['hero'], adjust: 0, context: [] },
}
const queue = []
foundry.dice.Roll = class {
  constructor(formula) {
    this.formula = formula
  }
  evaluate() {
    const nums = queue.shift()
    assert.ok(nums, this.formula)
    this.dice = [{ results: nums.map((result) => ({ result })) }]
    return this
  }
  toMessage(data) {
    return foundry.documents.ChatMessage.create({ ...data, rolls: [this] })
  }
}
const priorBook = squadSettings.get('squad')
squadSettings.set('squad', JSON.stringify({ ...JSON.parse(priorBook), carry: 1 }))
game.user = player
visibility = 'blind'
queue.push([24])
await (await session()).run(treatment)
assert.equal(medic.damage, 4)
assert.match(message.content, /Private roll/)
visibility = 'public'
queue.push([24])
await (await session()).run({ ...treatment, move: { ...treatment.move, adjust: -1 } })
assert.equal(medic.treated, false)
assert.match(message.content, /Pending GM review/)
assert.match(message.content, /Previous approach/)
assert.match(message.content, /Added 1 Snag · Even/)
assert.equal(JSON.parse(squadSettings.get('squad')).carry, 1)
await approveLatest()
assert.equal(JSON.parse(squadSettings.get('squad')).carry, 0)
squadSettings.set('squad', priorBook)
assert.equal(medic.treated, true)
assert.equal(medic.scarPending, true)
assert.equal(medic.damage, 3)
assert.equal(medic.stress, 0)
assert.equal(medic.infection, false)
queue.push([18])
await (await session()).run({ ...treatment, move: { ...treatment.move, kind: 'surgery' } })
assert.equal(medic.scarPending, false)
queue.push([98])
await (
  await session()
).run({
  type: 'field',
  roller: 'hero',
  move: {
    kind: 'group',
    participants: ['hero', 'medic'],
    skill: 'lore',
    second: '',
    context: [],
    adjust: 0,
  },
})
assert.equal(hero.skills.lore.advancement, true)
assert.equal(medic.skills.lore.advancement, false)
hero.updateSource({ sessionAwards: [true, false, false] })
queue.push([99], [4, 3], [10])
await (await session()).run({ type: 'review', bonus: ['melee', '', ''] })
assert.equal(hero.review.length, 2)
assert.equal(hero.skills.lore.rating, 30)
const review = new Soldier(hero.toObject(), { strict: true })
assert.equal(review.review[0].gain, 7)
assert.equal(review.review[1].gain, 0)
await (await session()).run({ type: 'accept' })
assert.equal(hero.skills.lore.rating, 37)
assert.equal(hero.skills.lore.advancement, false)
assert.equal(hero.sessions, 1)
assert.equal(hero.enlistment.skills.lore.rating, 30)
assert.deepEqual(hero.review, [])
await (
  await session()
).run({ type: 'milestone', choice: { kind: 'Feat', value: 'Lucky', replace: -1, detail: '' } })
assert.equal(new Soldier(hero.toObject(), { strict: true }).serviceFeats[1].name, 'Lucky')
assert.equal(hero.enlistment.feats.length, 1)
hero.updateSource({ stress: 4 })
queue.push([99, 15])
await (
  await session()
).run({
  type: 'field',
  roller: 'hero',
  move: { kind: 'trauma', trauma: 'Terror', context: [], adjust: 0 },
})
assert.equal(hero.recovery, 'hour')
assert.equal(hero.stress, 5)
assert.equal(hero.panic, true)
assert.deepEqual(queue, [])
// A11. Strict documents retain the calendar and prohibit manual increases on the sheet.
hero.updateSource({
  seasoned: true,
  serviceFlaws: [{ name: 'Weakened', id: 'weakened', effect: 'Weak', choices: [] }],
  weakenedDays: 29,
})
assert.equal(new Soldier(hero.toObject(), { strict: true }).weakenedDays, 29)
await assert.rejects(
  sheet.save({ 'skills.strength.rating': hero.skills.strength.rating + 1 }),
  /Weakened/,
)
{
  // The squad record is independent of scenes, tokens and the current Combat.
  game.combat = null
  game.combats.clear()
  game.user = gm
  gm.id = 'gm'
  const original = game.actors.get('hero')
  Object.assign(player, {
    id: 'player',
    name: 'Player',
    character: original,
    async update({ character }) {
      this.character = game.actors.get(character) ?? null
      return this
    },
  })
  game.users = new core.utils.Collection([
    [gm.id, gm],
    [player.id, player],
  ])
  game.actors = new core.utils.Collection([
    ['hero', original],
    ['medic', remote],
    ['foe', game.actors.get('foe')],
  ])
  for (const actor of [original, remote]) {
    actor.system.updateSource(
      new Soldier(
        {
          enlistment: actor === original ? enlistment : caster,
          skills: structuredClone(actor === original ? enlistment.skills : caster.skills),
        },
        { strict: true },
      ).toObject(),
    )
    actor.ownership = { default: 0, player: actor === original ? 3 : 2 }
    actor.testUserPermission = (user, level) =>
      user.isGM || actor.ownership[user.id] >= core.CONST.DOCUMENT_OWNERSHIP_LEVELS[level]
    actor.update = async (data, options) => {
      const system = core.utils.expandObject(data).system
      if (system) {
        actor.system.updateSource(system)
        return actor
      }
      if (data.ownership) {
        assert.deepEqual(options, { diff: false, recursive: false })
        actor.ownership = { ...data.ownership }
      } else if (Object.hasOwn(data, 'ownership.player'))
        actor.ownership.player = data['ownership.player']
      else throw Error('Unsupported ownership update')
      actor.isOwner = actor.ownership.player === 3
      return actor
    }
  }
  const directoryHeader = element()
  directoryHeader.querySelector = () => null
  hooks.renderActorDirectory({}, { querySelector: () => directoryHeader })
  await directoryHeader.children[0].children
    .find((b) => b.textContent === 'Squad and field play')
    .onclick()
  const squad = async () => (await panel._renderHTML()).props
  const order = async (o) => (await squad()).run(o)
  assert.deepEqual(Object.keys((await squad()).party), ['hero', 'medic'])
  const swap = { kind: 'handover', player: 'player', target: 'medic' }
  foundry.applications.api.DialogV2.confirm = () => false
  assert.equal(await order(swap), false)
  assert.equal(player.character, original)
  foundry.applications.api.DialogV2.confirm = () => true
  failSquadSave = true
  await assert.rejects(order(swap), /save failed/)
  assert.equal(remote.ownership.player, 2)
  assert.equal(player.character, original)
  failSquadSave = false
  await order(swap)
  assert.equal(player.character, remote)
  assert.equal(remote.ownership.player, 3)
  assert.equal(original.ownership.player, 3)
  await order({ ...swap, target: 'hero' })
  assert.equal(remote.ownership.player, 2)
  assert.deepEqual((await squad()).book.grants, [])
  await order(swap)
  await player.update({ character: 'hero' })
  await order({ ...swap, target: '' })
  assert.equal(remote.ownership.player, 2)
  assert.equal(original.ownership.player, 3)
  delete remote.ownership.player
  remote.ownership.otherOwner = 3
  await order(swap)
  remote.ownership.observer = 2
  await order({ ...swap, target: '' })
  assert.equal(player.character, null)
  assert.deepEqual(remote.ownership, { default: 0, otherOwner: 3, observer: 2 })
  await order({ ...swap, target: 'hero' })
  remote.ownership.player = 2
  const oldView = await squad()
  await order({ kind: 'duty', pc: 'medic' })
  assert.deepEqual((await squad()).book.duty, ['medic'])
  await assert.rejects(oldView.run({ kind: 'note', text: 'stale' }), /changed/)
  await order({ kind: 'intel', text: 'The guide is lying.' })
  await order({ kind: 'note', text: 'The guide offers a shortcut.' })
  assert.equal((await squad()).intel, 'The guide is lying.')
  assert.doesNotMatch(JSON.stringify((await squad()).book), /lying/)
  await order({ kind: 'start', name: 'Find a way around', goal: 3 })
  await order({ kind: 'approach', skill: 'lore', how: 'best' })
  game.user = player
  assert.equal((await squad()).intel, '')
  await assert.rejects(order({ kind: 'duty', pc: 'medic' }), /Only the GM/)
  const fieldMove = {
    pc: 'hero',
    participants: ['hero'],
    skill: 'lore',
    hazard: '',
    edge: true,
    armour: false,
    pay: false,
    adjust: 0,
  }
  const rollOrder = { kind: 'roll', move: fieldMove }
  await assert.rejects(
    order({ ...rollOrder, move: { ...fieldMove, participants: ['medic'], pc: 'medic' } }),
    /control/,
  )
  visibility = 'blind'
  await assert.rejects(order(rollOrder), /Public/)
  visibility = 'public'
  queue.push([20])
  await order(rollOrder)
  assert.equal((await squad()).book.objective.progress, 0)
  assert.match(message.content, /Awaiting GM/)
  game.user = gm
  const fieldCard = element()
  hooks.renderChatMessageHTML(message, fieldCard)
  const approve = fieldCard.children.at(-1)
  assert.equal(approve.textContent, 'Review field result')
  // A Hold applied after the player rolled must also block GM approval.
  hero.updateSource({ effects: [{ id: 'hold', source: 'medic', duration: 'Concentration' }] })
  await assert.rejects(approve.onclick(), /Held by magic/)
  assert.equal((await squad()).book.objective.progress, 0)
  hero.updateSource({ effects: [] })
  await approve.onclick()
  assert.equal((await squad()).book.objective.progress, 1)
  assert.equal((await squad()).book.carry, 1)
  await assert.rejects(approve.onclick(), /expired/)
  // Flint can decline Stitch's Edge on the sheet. It is still spent after reopening.
  const flintSheet = new Sheet()
  flintSheet.isEditable = true
  flintSheet.actor = remote
  const flintView = (await flintSheet._renderHTML()).props.live
  assert.equal(flintView.approach.carry, 1)
  queue.push([20])
  await flintSheet.test('lore', 'normal')
  assert.match(message.content, /Previous approach/)
  assert.equal((await squad()).book.carry, 0)
  assert.equal((await flintSheet._renderHTML()).props.live.approach, undefined)
  assert.equal(Object.hasOwn(medic.toObject(), 'approach'), false)
  // A player's critical cannot choose its own progress or be applied twice.
  {
    const dialog = foundry.applications.api.DialogV2
    const previous = dialog.prompt
    const oldBook = squadSettings.get('squad')
    game.user = player
    queue.push([1])
    await order(rollOrder)
    const card = element()
    game.user = gm
    hooks.renderChatMessageHTML(message, card)
    const review = card.children.at(-1)
    dialog.prompt = async () => null
    await review.onclick()
    assert.equal((await squad()).book.objective.progress, 1)
    dialog.prompt = async (opts) =>
      opts.ok.callback(null, {
        form: { elements: { benefit: { value: 'double' }, story: { value: '' } } },
      })
    await review.onclick()
    assert.equal((await squad()).book.objective.progress, 3)
    assert.match((await squad()).book.history.at(-1), /Double achievement/)
    await assert.rejects(review.onclick(), /expired/)
    dialog.prompt = previous
    squadSettings.set('squad', oldBook)
  }
  await order({ kind: 'approach', skill: 'lore', how: 'best' })
  queue.push([20])
  await order(rollOrder)
  assert.equal((await squad()).book.carry, 1)
  queue.push([83, 86])
  await order({ kind: 'roll', move: { ...fieldMove, hazard: 'fall10', skill: 'strength' } })
  assert.equal(hero.damage, 2)
  assert.equal(new Soldier(hero.toObject(), { strict: true }).actionOwed, true)
  assert.equal(hero.infection, true)
  assert.equal(hero.skills.strength.advancement, true)
  assert.equal((await squad()).book.carry, 0)
  assert.equal((await squad()).book.objective.progress, 2)
  queue.push([50])
  await order({ kind: 'luck' })
  assert.match(message.content, /Success/)
  assert.deepEqual((await squad()).book.played.find((x) => x.player === player.id).ids, [
    'hero',
    'medic',
  ])
  const decision = {
    kind: 'awards',
    votes: [true, false, true],
    players: [{ player: player.id, ids: ['hero', 'medic'] }],
  }
  failSquadSave = true
  await assert.rejects(order(decision), /save failed/)
  assert.equal(hero.squadSession, 0)
  assert.equal(medic.squadSession, 0)
  failSquadSave = false
  await order(decision)
  assert.equal(hero.squadSession, 1)
  assert.equal(medic.squadSession, 1)
  await assert.rejects(order(decision), /current session/)
  await assert.rejects(
    (await session()).run({ type: 'review', bonus: ['', '', ''] }),
    /player choices/,
  )
  const marks = {
    kind: 'marks',
    number: 1,
    player: player.id,
    choices: [{ pc: 'hero', skill: 'lore' }, null, { pc: 'medic', skill: 'guile' }],
  }
  game.user = player
  await assert.rejects(order({ ...marks, player: 'other' }), /own marks/)
  // The player has handed back their former sheet. Only the GM can validate its marks.
  delete remote.ownership.player
  await order(marks)
  assert.equal(hero.skills.lore.advancement, false)
  game.user = gm
  const selection = element()
  hooks.renderChatMessageHTML(message, selection)
  const reviewMarks = selection.children.at(-1)
  assert.equal(reviewMarks.textContent, 'Review player choices')
  await reviewMarks.onclick()
  await assert.rejects(reviewMarks.onclick(), /expired/)
  assert.equal(hero.skills.lore.advancement, true)
  assert.equal(hero.skills.strength.advancement, true)
  assert.equal(medic.skills.guile.advancement, true)
  await assert.rejects(
    (await session()).run({ type: 'review', bonus: ['', 'stealth', ''] }),
    /unanimous/,
  )
  await assert.rejects((await session()).run({ type: 'finishEmpty' }), /marked skills/)
  queue.push([23], [23])
  await (await session()).run({ type: 'review', bonus: ['', '', ''] })
  assert.equal(hero.review.length, 2)
  await (await session()).run({ type: 'accept' })
  await assert.rejects(order({ kind: 'closeSession' }), /current session/)
  sheet.actor = remote
  queue.push([23])
  await (await session()).run({ type: 'review', bonus: ['', '', ''] })
  await (await session()).run({ type: 'accept' })
  sheet.actor = original
  await order({ kind: 'closeSession' })
  await order({
    kind: 'awards',
    votes: [false, false, false],
    players: [{ player: player.id, ids: ['hero'] }],
  })
  await (await session()).run({ type: 'finishEmpty' })
  assert.equal(hero.squadSession, 0)
  assert.equal(hero.sessions, 2)
  await order({ kind: 'closeSession' })
  await order({ kind: 'approach', how: 'best', skill: 'lore' })
  queue.push([14])
  await order(rollOrder)
  await order({ kind: 'progress', change: 'complete' })
  assert.equal((await squad()).book.carry, 1)
  await order({ kind: 'used' })
  assert.equal((await squad()).book.carry, 0)
  await assert.rejects(order({ kind: 'used' }), /Check/)
  assert.deepEqual(queue, [])
  // The GM checks quantity, cost, the player dice and current ownership before committing.
  const deal = (move) => order({ kind: 'deal', move: { pc: 'hero', ...move } })
  const reverse = () => order({ kind: 'reverseDeal' })
  const initialWallet = hero.toObject().wallet
  game.user = player
  await assert.rejects(deal({ action: 'pay', recruit: false, amount: 10 }), /GM/)
  await assert.rejects(reverse(), /GM/)
  await assert.rejects(deal({ pc: 'medic', action: 'savings', period: 1 }), /enlisted soldier/)
  remote.ownership.player = 2
  await assert.rejects(deal({ pc: 'medic', action: 'savings', period: 1 }), /control/)
  game.user = gm
  const changeSettings = game.settings.set
  game.settings.set = async (scope, k, v) => {
    if (k === 'squad') throw Error('Interrupted transaction')
    return changeSettings(scope, k, v)
  }
  await assert.rejects(
    deal({ action: 'pay', recruit: true, amount: 100 }),
    /Interrupted transaction/,
  )
  assert.deepEqual(hero.wallet, initialWallet)
  game.settings.set = changeSettings
  await deal({ action: 'pay', recruit: true, amount: 100 })
  assert.equal(hero.wallet[0], enlistment.coins.cp + 50)
  assert.equal((await squad()).canReverse, true)
  await reverse()
  assert.deepEqual(hero.wallet, initialWallet)
  await assert.rejects(reverse(), /last transaction/)
  const qty = (s) => s.stock.find((i) => i.id === 'days-rations')?.quantity
  await deal({ action: 'handoff', target: 'medic', item: 'days-rations', qty: 2 })
  assert.equal(qty(hero), 1)
  assert.equal(qty(medic), 5)
  const state = medic.toObject().stock
  medic.updateSource({ stock: [] })
  await assert.rejects(reverse(), /last transaction/)
  medic.updateSource({ stock: state })
  await reverse()
  assert.deepEqual(hero.stock, [])
  assert.deepEqual(medic.stock, [])
  // 0.13.1. A transfer preserves the original casting through a save and Undo.
  const blade = {
    id: 'keenness',
    item: 'sword',
    source: 'medic',
    casting: 'transfer',
    seconds: 5,
    duration: '1 round',
    amount: 1,
  }
  hero.updateSource({ effects: [blade] })
  const passSword = { action: 'handoff', target: 'medic', item: 'sword', qty: 1 }
  await deal(passSword)
  assert.deepEqual(hero.effects, [])
  assert.equal(hero.stock.find((i) => i.id === 'sword').quantity, 0)
  const carrying = new Soldier(medic.toObject(), { strict: true })
  assert.deepEqual(carrying.effects, [blade])
  assert.equal(carrying.stock.find((i) => i.id === 'sword').quantity, 2)
  await reverse()
  assert.deepEqual(hero.effects, [blade])
  assert.deepEqual(medic.effects, [])
  assert.deepEqual(hero.stock, [])
  assert.deepEqual(medic.stock, [])
  hero.updateSource({ effects: [] })
  queue.push([11])
  await order({ kind: 'roll', move: { ...fieldMove, hazard: 'forage', skill: 'alertness' } })
  assert.equal((await squad()).book.finds[0].days, 5)
  await deal({ action: 'feed', group: ['hero', 'medic'], index: 0 })
  assert.equal((await squad()).book.finds[0].meals.length, 1)
  await reverse()
  assert.equal((await squad()).book.finds[0].meals.length, 0)
  game.user = player
  const savings = { action: 'savings', period: 1 }
  visibility = 'blind'
  await assert.rejects(deal(savings), /Public/)
  visibility = 'public'
  queue.push([99], [6])
  await deal(savings)
  const savingsMsg = message
  assert.equal(hero.debts.length, 0)
  assert.equal(savingsMsg.rolls.length, 2)
  const reviewTest = () => {
    game.user = gm
    const card = element()
    hooks.renderChatMessageHTML(savingsMsg, card)
    return card.children.at(-1).onclick()
  }
  original.ownership.player = 2
  await assert.rejects(reviewTest(), /ownership/)
  original.ownership.player = 3
  foundry.applications.api.DialogV2.confirm = () => false
  await reviewTest()
  assert.equal(hero.savingsPeriods, 0)
  foundry.applications.api.DialogV2.confirm = () => true
  await reviewTest()
  assert.equal(hero.savingsPeriods, 1)
  assert.equal(new Soldier(hero.toObject(), { strict: true }).debts[0].cp, 600)
  assert.equal(hero.skills.command.advancement, true)
  await assert.rejects(reviewTest(), /expired/)
  await assert.rejects(deal(savings), /six months/)
  await reverse()
  assert.deepEqual(hero.debts, [])
  assert.equal(hero.savingsPeriods, 0)
  assert.equal(hero.skills.command.advancement, false)
  await order({
    kind: 'deal',
    move: { pc: 'hero', action: 'savings', period: 1 },
    table: { dice: [11], extra: 4 },
  })
  assert.equal(hero.wallet[1], enlistment.coins.sp + 4)
  await order({ kind: 'start', name: 'Look for safe passage', goal: 2 })
  await order({ kind: 'approach', how: 'best', skill: 'lore' })
  queue.push([17])
  await order(rollOrder)
  const stakeBalance = hero.wallet[0]
  game.user = player
  queue.push([11, 88])
  await deal({ action: 'gamble', amount: 2, mode: 'edge' })
  assert.match(message.content, /Previous approach/)
  assert.equal((await squad()).book.carry, 1)
  game.user = gm
  const betCard = element()
  hooks.renderChatMessageHTML(message, betCard)
  await betCard.children.at(-1).onclick()
  assert.equal((await squad()).book.carry, 0)
  assert.equal(hero.wallet[0], stakeBalance + 2)
  await reverse()
  assert.equal(hero.wallet[0], stakeBalance)
  assert.equal((await squad()).book.carry, 1)
  assert.deepEqual(queue, [])
}
const source = await readFile(join(pkg, 'company.mjs'), 'utf8')
for (const term of [
  'privateIdentity',
  'black-company.backup',
  'Private-only reminder',
  'Kenna',
  '/Users/',
]) {
  assert(
    !source.includes(term) && !JSON.stringify([enlistment, caster]).includes(term),
    'Unwanted content found in package',
  )
}
console.log(
  'Foundry',
  globalThis.release.version,
  'verified',
  system.version + ', both manifests, closed spell replies, critical field benefits, round opening, continued Fire Talent, exemptions, paid Snags and Undo, group Dispel and undo, enchanted weapon transfer and undo, multi-owner spells and retries, anchor requests, support expiry, siege injuries, errancy, stun timing, conscious casualties, persistent sorcery, multi-player captures, siege days and positions, player awards, stores and money, shared approaches, field wounds, delegated rolls, actors, visibility, player approval, treatment, trauma, group tests, advancement, supplies, equipment, ambush, restraint, pursuit, battles, sieges, spell approval, preparation, undo, replay, squad handover, objectives, hazards, shared awards and wider losses.',
)
