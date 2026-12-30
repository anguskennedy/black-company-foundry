import { snapshot, checkApproach, withApproach, checkRuling } from './approach.mjs'
import { requireOpening, requireBoardAttack } from './anchors'
import { ranks, settleRanks } from './ranks'
import { tacticPlan, tacticResult } from './tactics'
import { publicChoices } from './sorcery'
import { spellFlow } from './spell-flow.mjs'
import { settle } from './weave'
import { artillery, battle, captureDue, soldiers, siege } from './war'
import { arcanaDefaults, crumble, guidedShot } from './arcana'
import { reviewTreatment } from './campaign-actions.mjs'
import { serviceDefaults } from './service'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Orders } from './orders'
import { active, hostile, side, sides, setObjective, brief, standard } from './objectives'
import { BattleSheet, EnemySheet } from './battle-sheet'
import { ford, out, profiles, profileFor, qualities } from './enemies'
import {
  advance,
  clearRestraints,
  referee,
  move,
  preview,
  resolve,
  start,
  unit,
  able,
  turn,
  rangeTarget,
  consciousness,
  tokenStatus,
} from './skirmish'
import { testRoll, postRoll, values, reviewedDice } from './rolls.mjs'

const id = 'black-company'
const { Actor, Scene, Combat, ChatMessage } = foundry.documents
const { Hooks } = foundry.helpers
const { BooleanField, NumberField, StringField, ArrayField, SchemaField } = foundry.data.fields
const state = (combat) => combat?.getFlag(id, 'skirmish')
const asset = (name) => 'systems/' + id + '/' + name
const error = (e) =>
  ui.notifications.error(foundry.utils.escapeHTML(e.message || 'Skirmish update failed.'))
const key = 'cinder-ford'
const title = 'Cinder Ford'
const art = (p) => asset(p + '.svg')
const icon = (p) =>
  art(['watch', 'regular', 'heavy', 'partisan', 'guard'].includes(p) ? p : 'guard')
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const Dialog = () => foundry.applications.api.DialogV2
let board,
  working = false

export function reactWindow(Base) {
  return class extends Base {
    _replaceHTML(component, content) {
      if (this.mount !== content) {
        this.root?.unmount()
        this.mount = content
        this.root = createRoot(content)
      }
      flushSync(() => this.root.render(component))
      const header = content.closest?.('.bc-window')?.querySelector('.window-header')
      if (header) Hooks.callAll?.('blackCompanyHeader', header)
    }
    _onClose(options) {
      this.root?.unmount()
      this.mount = this.root = null
      super._onClose(options)
    }
  }
}

class EnemyData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      effects: new ArrayField(new foundry.data.fields.ObjectField(), { initial: [] }),
      magnitude: new NumberField({ integer: true, min: 0, max: 4, initial: 0, nullable: false }),
      field: new StringField({ initial: 'ordinary', nullable: false }),
      veiled: new BooleanField({ initial: false }),
      severed: new BooleanField({ initial: false }),
      slots: new ArrayField(new StringField(), { initial: [] }),
      usedSlots: new ArrayField(new NumberField({ integer: true, min: 0, max: 7 }), {
        initial: [],
      }),
      fireFocus: new StringField({ initial: '', nullable: false }),
      magicFocus: new StringField({ initial: '', nullable: false }),
      exhausted: new BooleanField({ initial: false }),
      sick: new BooleanField({ initial: false }),
      customName: new StringField({ initial: '', nullable: false, required: true }),
      customTraits: new ArrayField(new StringField({ choices: Object.keys(qualities) }), {
        initial: [],
      }),
      customWeapons: new ArrayField(
        new SchemaField({
          name: new StringField({ required: true, blank: false, nullable: false }),
          hit: new NumberField({ integer: true, min: 0, max: 5, required: true, nullable: false }),
          crit: new NumberField({ integer: true, min: 0, max: 5, required: true, nullable: false }),
          range: new NumberField({ integer: true, min: 0, max: 9999, initial: 0, nullable: false }),
          reload: new NumberField({ integer: true, min: 0, max: 99, initial: 0, nullable: false }),
          pierce: new BooleanField({ initial: false }),
          ignoreArmour: new BooleanField({ initial: false }),
          notes: new StringField({ initial: '', nullable: false }),
        }),
        { initial: [] },
      ),
      profile: new StringField({
        choices: Object.keys(profiles),
        required: true,
        nullable: false,
        initial: 'watch',
      }),
      damage: new NumberField({
        integer: true,
        min: 0,
        max: 5,
        required: true,
        nullable: false,
        initial: 0,
      }),
      retreated: new BooleanField({ initial: false }),
      withdrawWounded: new BooleanField({ initial: false }),
      notes: new StringField({ initial: '', required: true, nullable: false }),
    }
  }
}
class NPCSheet extends reactWindow(foundry.applications.sheets.ActorSheetV2) {
  static name = 'CompanyEnemySheet'
  static DEFAULT_OPTIONS = {
    tag: 'div',
    classes: ['bc-window'],
    position: { width: 505, height: 565 },
    window: { resizable: true, icon: 'fa-solid fa-shield-halved' },
  }
  async _renderHTML() {
    const a = this.actor
    return createElement(EnemySheet, {
      name: a.name,
      img: a.img,
      n: a.system.toObject(),
      arcane: arcane(this),
      error,
      disabled: !this.isEditable,
      save: async (patch) => {
        if (!this.isEditable) return
        try {
          // A stun applied from the enemy sheet also costs an action. If the
          // foe already acted, the lost action belongs to the next round.
          const combat = game.combat
          const k = keyOf(combat, a)
          if (game.user.isGM && patch.damage === 1 && k) {
            await lock(async () => {
              const before = read(combat)
              const fight = structuredClone(before.f)
              const foe = unit(fight, k)
              foe.skip = foe.spent
              foe.spent = true
              if (fight.pending === k) fight.pending = ''
              fight.revision++
              fight.last = a.name + ' · Stunned'
              await commit(combat, before, { fight, changes: { [k]: patch } })
            })
            return
          }
          await a.update({ system: patch })
        } catch (e) {
          error(e)
        }
      },
    })
  }
}

// New encounters use token IDs. Old flag and undo records keep their Actor keys.
function member(combat, k) {
  const u = state(combat)?.units.find((u) => u.id === k)
  const c = combat.combatants.find((c) => (u?.token ? c.tokenId === u.token : c.actorId === k))
  if (!c?.token) throw Error('Missing combat token. Restore it or end the encounter.')
  return c.token
}
function actorOf(token) {
  const actor = token.actor ?? (token.actorLink ? game.actors.get(token.actorId) : undefined)
  if (!actor) throw Error('Missing token actor. Check the scene.')
  return actor
}
const actorAt = (combat, k) => actorOf(member(combat, k))
function keyOf(combat, actor) {
  if (!state(combat)) return
  return state(combat).units.find((u) => actorAt(combat, u.id) === actor)?.id
}
export function inCombat(actor) {
  const c = game.combat
  if (!state(c) || c.combatants.some((row) => !row.token)) return false
  const k = keyOf(c, actor)
  if (!k) return false
  const { f, r } = read(c)
  return active(side(f, r, k)) && !turn(f, r).result
}
export function checkSheetAttack(actor, test) {
  if (!test?.weapon || !inCombat(actor)) return
  const { f, r } = read(game.combat)
  requireBoardAttack(f, r)
}
// Use the token document itself. Two independent enemies can share both a
// name and a base Actor, and old encounters can still use Actor keys.
function sheetTargets(combat, { f, r }, pc) {
  const selected = [...(game.user.targets ?? [])]
  const targets = turn(f, r).targets.filter((k) => {
    if (!hostile(f, r, pc, k)) return false
    const token = member(combat, k)
    return (
      token.parent === globalThis.canvas?.scene &&
      token.object?.visible &&
      (game.user.isGM || !token.hidden)
    )
  })
  const foe =
    selected.length === 1
      ? targets.find((k) => member(combat, k) === selected[0].document)
      : undefined
  return { targets, foe, count: selected.length }
}
const autoAttacks = () => game.settings.get(id, 'autoApplyAttacks')
export function sheetAttack(sheet, view) {
  if (!view.combat) return
  const { doc: combat, self: pc, f, r, distances } = view
  const current = (move) => {
    if (!sheet.isEditable || game.combat !== combat || keyOf(combat, sheet.actor) !== pc)
      throw Error('The encounter or soldier changed. Reopen the sheet.')
    return sheetTargets(combat, check(combat, view, move), pc)
  }
  return {
    f,
    r,
    pc,
    distances,
    ...sheetTargets(combat, view, pc),
    automatic: autoAttacks() && !!game.users?.activeGM,
    target: (k) => {
      try {
        if (!current().targets.includes(k)) throw Error('Choose a visible opponent.')
        member(combat, k).object.setTarget(true, { releaseOthers: true })
      } catch (e) {
        error(e)
        sheet.render().catch(error)
      }
    },
    open: () => show(combat),
    run: (m) =>
      lock(async () => {
        const verifyTarget = () => {
          if (m.pc !== pc || !m.foe || current(m).foe !== m.foe)
            throw Error('Your target changed. Check the opponent before attacking.')
        }
        verifyTarget()
        return play(combat, view, m, verifyTarget)
      }),
  }
}
function roster(entries) {
  const r = { names: {}, pc: {}, npc: {}, refs: {} }
  const names = new Map()
  for (const [k, t] of entries) {
    const a = actorOf(t),
      data = snapshot(a)
    r.refs[k] = a.uuid ?? a.id ?? k
    const name = t.name || a.name
    names.set(name, (names.get(name) ?? 0) + 1)
    r.names[k] = name + (names.get(name) > 1 ? ' · ' + names.get(name) : '')
    if (a.type === 'soldier' && data.enlistment) r.pc[k] = data
    else if (a.type === 'npc') r.npc[k] = data
    else throw Error('Finish enlisting the soldier before starting a skirmish.')
  }
  return r
}
// Use the saved position for both replay and range, even during an animated move.
function position(t) {
  const { x, y, level, elevation } = t._source
  return { _id: t.id, x, y, level, elevation }
}
function read(combat) {
  const f = structuredClone(state(combat))
  if (!f) throw Error('Open an active Company skirmish.')
  const entries = f.units.map((u) => [u.id, member(combat, u.id)])
  const r = roster(entries)
  const centers = new Map(entries.map(([k, t]) => [k, t.getCenterPoint(t._source)]))
  const grid = combat.scene.grid
  const label = String(grid.units ?? 'yd')
    .trim()
    .toLowerCase()
  const yards = ['ft', 'feet', 'foot', 'ft.'].includes(label)
    ? 1 / 3
    : ['m', 'metres', 'meters', 'metre', 'meter'].includes(label)
      ? 1 / 0.9144
      : 1
  // Foundry gives x/y in pixels and absolute elevation in scene units.
  // Adding a level's base here would count its height twice.
  const unitsPerPixel = grid.distance / grid.size
  const distances = {}
  for (const a of Object.keys(r.names))
    for (const b of Object.keys(r.names)) {
      if (a === b) {
        distances[a + ':' + b] = 0
        continue
      }
      const x = centers.get(a),
        y = centers.get(b)
      if (!x || !y) throw Error('Missing combat token. Restore it or end the encounter.')
      const distance = Math.hypot(
        (x.x - y.x) * unitsPerPixel,
        (x.y - y.y) * unitsPerPixel,
        (x.elevation ?? 0) - (y.elevation ?? 0),
      )
      distances[a + ':' + b] = Math.round(distance * yards * 10) / 10
    }
  return { f, r, distances }
}

// Only fields used in play belong in the reset record. Never include identity, field notes or enrolment.
function baseline(r) {
  const rows = {}
  for (const [k, s] of Object.entries(r.pc)) {
    const fields = [
      ...Object.keys(arcanaDefaults()),
      'damage',
      'unconscious',
      'stress',
      'infection',
      'treated',
      'injuries',
      'dailyUses',
      'stock',
      'late',
      'restReady',
      'scarPending',
      'panic',
      'headMinutes',
      'trauma',
      'recovery',
      'stressFloor',
      'seasoned',
      'serviceFeats',
      'serviceFlaws',
      'weakenedDays',
      'shield',
      'worn',
      'armourId',
      'injuryHistory',
      'woundCount',
      'actionOwed',
      'dyingSuccess',
      'dyingFailure',
      'spent',
      'focus',
      'prepared',
      'conditions',
    ]
    const before = Object.fromEntries(fields.map((field) => [field, s[field]]))
    for (const [skill, v] of Object.entries(s.skills)) {
      before['skills.' + skill + '.advancement'] = v.advancement
      before['skills.' + skill + '.rating'] = v.rating
    }
    rows[k] = before
  }
  for (const [k, n] of Object.entries(r.npc))
    rows[k] = {
      damage: n.damage,
      retreated: n.retreated,
      effects: n.effects,
      usedSlots: n.usedSlots,
      magicFocus: n.magicFocus,
      fireFocus: n.fireFocus,
      exhausted: n.exhausted,
      sick: n.sick,
      severed: n.severed,
      veiled: n.veiled,
      field: n.field,
      magnitude: n.magnitude,
    }
  return rows
}
function participants(scene, combat) {
  const tokens = scene.tokens.contents
  const selected = new Set((globalThis.canvas?.tokens?.controlled ?? []).map((t) => t.id))
  const prior = state(combat)
  const names = new Map()
  return tokens.flatMap((t) => {
    const old = prior?.units.find((u) => member(combat, u.id).id === t.id)
    if ((t.hidden && !old) || !t.actorId) return []
    const a = t.actor ?? game.actors.get(t.actorId)
    if (!a || !(a.type === 'npc' || (a.type === 'soldier' && a.system.enlistment))) return []
    const name = t.name || a.name
    names.set(name, (names.get(name) ?? 0) + 1)
    const kind = a.type === 'soldier' ? 'Soldier' : profileFor(a.system).name
    const shared =
      t.actorLink && tokens.some((b) => b.id !== t.id && b.actorLink && b.actorId === t.actorId)
    const def =
      a.type === 'soldier' || t.disposition > 0
        ? 'company'
        : t.disposition === 0
          ? 'neutral'
          : 'opposition'
    return [
      {
        id: t.id,
        kind,
        img: t.texture.src || a.img,
        shared,
        existing: !!old,
        name: name + (names.get(name) > 1 ? ' · ' + names.get(name) : ''),
        side: old
          ? (old.side ?? (a.type === 'soldier' ? 'company' : 'opposition'))
          : combat || (selected.size && !selected.has(t.id))
            ? 'exclude'
            : def,
      },
    ]
  })
}
function combatant(scene, t) {
  const a = actorOf(t)
  return {
    actorId: t.actorId,
    sceneId: scene.id,
    tokenId: t.id,
    name: t.name,
    img: t.texture.src,
    defeated: a.type === 'npc' ? out(a.system) : !able(a.system),
  }
}
class EncounterOrders extends reactWindow(foundry.applications.api.ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'company-orders',
    classes: ['bc-window'],
    tag: 'div',
    position: { width: 560, height: 700 },
    window: { title: 'Encounter setup', resizable: true, icon: 'fa-solid fa-users' },
  }
  async _renderHTML() {
    const { scene, combat } = this
    const candidates = participants(scene, combat)
    const before = combat && read(combat)
    return createElement(Orders, {
      scene: scene.name,
      candidates,
      fight: before?.f,
      error,
      cancel: () => this.close(),
      save: (opts) =>
        lock(async () => {
          if (!game.user.isGM) throw Error('Only the GM can change participants.')
          if (!same(candidates, participants(scene, combat)))
            throw Error('Scene changed. Reopen encounter setup.')
          if (before) check(combat, before)
          else if (game.combats.find((c) => c.scene?.id === scene.id && state(c)))
            throw Error('An encounter already exists on this scene.')
          const picked = candidates.filter((t) => opts.roles[t.id] !== 'exclude')
          if (
            !picked.every((t) => Object.hasOwn(sides, opts.roles[t.id])) ||
            !picked.some((t) => active(opts.roles[t.id])) ||
            candidates.some((t) => t.existing && !picked.includes(t))
          )
            throw Error('Choose valid sides and at least one active participant.')
          const separate = picked.filter((t) => t.shared)
          if (separate.length && !opts.unlink)
            throw Error('Confirm independent sheets for shared actors.')
          const fight = before ? structuredClone(before.f) : {}
          setObjective(fight, opts.objective, opts.goal, opts.reset)
          const accepted = separate.map((t) => ({ _id: t.id, actorLink: false }))
          const added = picked.filter((t) => !t.existing)
          let joined = [],
            saved = false
          try {
            if (accepted.length) await scene.updateEmbeddedDocuments('Token', accepted)
            const tokens = picked.map((t) => scene.tokens.get(t.id))
            if (separate.some((t) => scene.tokens.get(t.id).actorLink))
              throw Error('Could not separate the selected tokens.')
            if (!combat) {
              await begin(scene, tokens, opts)
              saved = true
            } else {
              const initial = JSON.parse(combat.getFlag(id, 'initial'))
              initial.sides ??= {}
              for (const u of fight.units) {
                const token = member(combat, u.id)
                initial.sides[u.id] ??= side(before.f, before.r, u.id)
                u.side = opts.roles[token.id]
                u.token = token.id
              }
              if (added.length) {
                const reinforcements = added.map((t) => scene.tokens.get(t.id))
                const extra = roster(reinforcements.map((t) => [t.id, t]))
                for (const u of start(extra).units) {
                  if (fight.units.some((row) => row.id === u.id))
                    throw Error('Duplicate participant key.')
                  fight.units.push({ ...u, token: u.id, side: opts.roles[u.id] })
                  initial.sides[u.id] = 'reserve'
                }
                Object.assign(initial.actors, baseline(extra))
                initial.positions.push(...reinforcements.map(position))
                joined = await combat.createEmbeddedDocuments(
                  'Combatant',
                  reinforcements.map((t) => combatant(scene, t)),
                )
              }
              if (!same(state(combat), before.f)) throw Error('The encounter changed during setup.')
              for (const field of ['pending', 'bonus']) {
                const k = fight[field]
                if (k && side(fight, before.r, k) !== side(before.f, before.r, k)) fight[field] = ''
              }
              clearRestraints(fight, before.r)
              fight.revision++
              fight.last = 'Encounter updated · ' + fight.objective.name
              const undo =
                added.length || accepted.length
                  ? ''
                  : JSON.stringify({ fight: undoState(before.f), old: {}, applied: {} })
              if (
                !(await combat.update({
                  ['flags.' + id + '.skirmish']: fight,
                  ['flags.' + id + '.undo']: undo,
                  ['flags.' + id + '.initial']: JSON.stringify(initial),
                }))
              )
                throw Error('Could not save encounter.')
              saved = true
            }
          } catch (e) {
            if (!saved) {
              if (joined.length)
                await combat.deleteEmbeddedDocuments(
                  'Combatant',
                  joined.map((c) => c.id),
                )
              if (accepted.length)
                await scene.updateEmbeddedDocuments(
                  'Token',
                  accepted.map((t) => ({ ...t, actorLink: true })),
                )
            }
            throw e
          }
          await this.close()
          if (combat) await show(combat)
        }),
    })
  }
}
async function orders(scene, combat) {
  if (!game.user.isGM) throw Error('Only the GM can configure an encounter.')
  if (!scene) throw Error('Open a scene first.')
  const existing = foundry.applications.instances?.get('company-orders')
  if (existing?.rendered) {
    if (existing.scene === scene && existing.combat === combat) {
      await existing.maximize()
      return existing.bringToFront()
    }
    await existing.close()
  }
  const window = new EncounterOrders()
  window.scene = scene
  window.combat = combat
  return window.render({ force: true })
}
async function begin(scene, tokens, opts) {
  const existing = game.combats.find((c) => c.scene?.id === scene.id && state(c))
  if (existing) return show(existing)
  const r = roster(tokens.map((t) => [t.id, t]))
  const fight = start(r)
  setObjective(fight, opts?.objective ?? { ...standard, name: 'Break the line' }, opts?.goal ?? 4)
  const initial = { actors: baseline(r), positions: tokens.map(position), sides: {} }
  for (const u of fight.units) {
    u.token = u.id
    u.side = opts?.roles[u.id] ?? side(fight, r, u.id)
    initial.sides[u.id] = u.side
  }
  const combat = await Combat.create({
    name: scene.name,
    scene: scene.id,
    active: true,
    round: 0,
    turn: null,
    combatants: tokens.map((t) => combatant(scene, t)),
    flags: { [id]: { skirmish: fight, initial: JSON.stringify(initial) } },
  })
  if (!combat) throw Error('Could not create the encounter.')
  await combat.update({ round: 1, turn: null }, { companyRound: true, turnEvents: false })
  return show(combat)
}

async function setup(enlist) {
  if (!game.user.isGM) throw Error('Ask the GM to set up the ford.')
  let scene = game.scenes.find((s) => s.getFlag(id, 'site') === key)
  const previous = game.combats.find((c) => state(c) && c.scene?.getFlag(id, 'site') === key)
  if (previous) return show(previous)
  const entries = []
  for (const [sample, x, y] of [
    ['stitch', 6, 9],
    ['flint', 4, 11],
  ]) {
    const a = await enlist(sample, null, true)
    if (!a) throw Error('Could not enlist ' + sample + '.')
    entries.push({ a, x, y, src: art(sample === 'stitch' ? 'mark' : 'sorcerer'), friendly: true })
  }
  for (const foe of ford) {
    let a = game.actors.find((a) => a.type === 'npc' && a.getFlag(id, 'ford') === foe.key)
    if (!a)
      a = await Actor.create(
        {
          name: foe.name,
          type: 'npc',
          img: icon(foe.profile),
          system: { profile: foe.profile, notes: foe.notes },
          flags: { [id]: { ford: foe.key } },
          prototypeToken: {
            name: foe.name,
            texture: { src: icon(foe.profile) },
            actorLink: true,
            disposition: -1,
          },
        },
        { renderSheet: false },
      )
    entries.push({ a, x: foe.x, y: foe.y, src: a.img, friendly: false })
  }
  if (!scene) {
    const level = Scene.metadata.defaultLevelId
    scene = await Scene.create(
      {
        name: title,
        active: false,
        navigation: true,
        width: 1800,
        height: 1200,
        padding: 0,
        tokenVision: false,
        grid: {
          type: CONST.GRID_TYPES.SQUARE,
          size: 60,
          distance: 1,
          units: 'yd',
          alpha: 0.16,
          color: '#39291d',
        },
        initialLevel: level,
        levels: [{ _id: level, name: 'River crossing', background: { src: asset('ford.webp') } }],
        flags: { [id]: { site: key } },
      },
      { renderSheet: false },
    )
  }
  const missing = entries.filter(({ a }) => !scene.tokens.some((t) => t.actorId === a.id))
  if (missing.length)
    await scene.createEmbeddedDocuments(
      'Token',
      missing.map(({ a, x, y, src, friendly }) => ({
        name: a.name,
        actorId: a.id,
        actorLink: true,
        texture: { src },
        x: x * 60,
        y: y * 60,
        disposition: friendly ? 1 : -1,
        displayName: CONST.TOKEN_DISPLAY_MODES.ALWAYS,
        level: scene.initialLevel.id,
      })),
    )
  if (!scene.active) await scene.activate()
  else if (canvas.scene?.id !== scene.id) await scene.view()
  await begin(
    scene,
    entries.map(({ a }) => scene.tokens.find((t) => t.actorId === a.id)),
  )
}

async function writeChanges(combat, changes, before = {}) {
  const linked = [],
    local = []
  for (const [k, patch] of Object.entries(changes)) {
    // Replay includes untouched opponents. An unchanged synthetic actor can return
    // no document from update(), just like a cancelled write.
    if (same(before[k], patch)) continue
    const a = actorAt(combat, k)
    const data = Object.fromEntries(
      Object.entries(patch).map(([key, val]) => ['system.' + key, val]),
    )
    if (member(combat, k).actorLink) linked.push({ _id: a.id, ...data })
    else local.push([a, data])
  }
  if (linked.length) await Actor.updateDocuments(linked, { companyAction: true })
  for (const [actor, data] of local) {
    if (!(await actor.update(data, { companyAction: true })))
      throw Error('Could not update the token sheet.')
  }
}
function undoState(f) {
  // Flags merge nested objects. Supply defaults that older fights omitted.
  return {
    ranks: null,
    attacks: { hit: 0, miss: 0 },
    opening: '',
    war: null,
    otherMomentum: false,
    alliedGuards: -1,
    ...f,
    site: f.site
      ? { others: [], advanced: [], lastTool: -1, artillery: artillery(f.site), ...f.site }
      : null,
    objective: brief(f),
  }
}
function capture(combat, changes) {
  const data = {}
  for (const [k, patch] of Object.entries(changes)) {
    const s = actorAt(combat, k).system.toObject()
    data[k] = Object.fromEntries(
      Object.keys(patch).map((field) => [field, foundry.utils.getProperty(s, field)]),
    )
  }
  return data
}
function defeated(combat) {
  return combat.combatants.contents.flatMap((c) => {
    const a = c.token?.actor ?? game.actors.get(c.actorId)
    if (!a) return []
    const down = a.type === 'npc' ? out(a.system) : !able(a.system)
    return down !== c.defeated ? [{ _id: c.id, defeated: down }] : []
  })
}
function check(combat, before, move) {
  const now = read(combat)
  if (!game.combats.has(combat.id) || !same(now.f, before.f) || !same(now.r, before.r))
    throw Error('The encounter changed. Check the current round before rolling again.')
  if (move && move.distance !== now.distances[move.pc + ':' + rangeTarget(move)])
    throw Error('The target moved during the roll. Check the new range.')
  return now
}
async function commit(combat, before, result, remember = true, move) {
  if (!game.user.isGM) throw Error('Only the GM can apply results.')
  check(combat, before, move)
  const { fight, changes } = result
  if (remember && !result.settled) settle(before.r, changes)
  if (remember) clearRestraints(fight, before.r, changes)
  const old = capture(combat, changes)
  return withApproach(
    result.approach,
    async (receipt) => {
      let applied
      try {
        await writeChanges(combat, changes, old)
        applied = capture(combat, changes)
        if (!same(applied, changes)) throw Error('Some actors could not update. Check the sheets.')
        const update = {
          round: fight.round,
          turn: null,
          ['flags.' + id + '.skirmish']: fight,
          ['flags.' + id + '.undo']: remember
            ? JSON.stringify({ fight: undoState(before.f), old, applied, receipt })
            : '',
        }
        // Extend older reset records with the pre-action values of fields they never saved.
        // Never guess a character's existing service history or replace an earlier snapshot.
        const snapshot = remember && Object.keys(old).length && combat.getFlag(id, 'initial')
        if (snapshot) {
          const initial = JSON.parse(snapshot)
          let extended = false
          for (const [k, fields] of Object.entries(old)) {
            const original = initial.actors[k]
            for (const [key, value] of Object.entries(fields)) {
              if (!original || Object.hasOwn(original, key)) continue
              original[key] = value
              extended = true
            }
          }
          if (extended) update['flags.' + id + '.initial'] = JSON.stringify(initial)
        }
        const marked = defeated(combat)
        if (marked.length) update.combatants = marked
        if (
          !same(state(combat), before.f) ||
          !(await combat.update(update, { companyRound: true, turnEvents: false }))
        )
          throw Error('The round changed before the action was saved.')
      } catch (e) {
        const now = capture(combat, changes)
        const rollback = {}
        for (const [k, fields] of Object.entries(old)) {
          for (const [field, v] of Object.entries(fields)) {
            if (!same(now[k][field], v) && same(now[k][field], changes[k][field]))
              (rollback[k] ??= {})[field] = v
          }
        }
        await writeChanges(combat, rollback)
        throw e
      }
    },
    result.restore,
  )
}

// The GM's combat flag is the authoritative request. A player supplies only dice and
// the legal stress choice. The request survives reconnects and expires on revision.
const callKey = 'flags.' + id + '.tacticCall'
export function currentCall(combat) {
  const v = combat?.getFlag(id, 'tacticCall')
  if (!v) return
  const call = JSON.parse(v)
  if (state(combat)?.revision === call.revision) return call
}
function tacticStamp(combat, before) {
  return before.f.units.map((u) => actorAt(combat, u.id)._stats?.modifiedTime ?? 0)
}
function validateCall(combat, before, ref, user) {
  const call = currentCall(combat)
  if (
    !call ||
    call.ref !== ref ||
    !user ||
    user.isGM ||
    call.player !== user.id ||
    !actorAt(combat, call.order.pc).testUserPermission(user, 'OWNER') ||
    !same(call.stamp, tacticStamp(combat, before))
  )
    throw Error('Expired roll request or changed ownership.')
  checkApproach(call.approach)
  return call
}
export function submitted(call) {
  return game.messages?.contents?.find(
    (m) => m.author?.id === call.player && m.getFlag(id, 'tacticRoll')?.ref === call.ref,
  )
}
async function requestTactic(combat, before, order, plan, series, prior) {
  const { player, ...m } = order
  const user = game.users.get(player)
  if (!user || user.isGM || !actorAt(combat, m.pc).testUserPermission(user, 'OWNER'))
    throw Error('Choose a player who owns the soldier.')
  const call = {
    ref: foundry.utils.randomID(),
    combat: combat.id,
    revision: before.f.revision,
    order: m,
    series,
    player,
    stamp: tacticStamp(combat, before),
    approach: before.r.pc[m.pc].approach,
  }
  if (!(await combat.update({ [callKey]: JSON.stringify(call) })))
    throw Error('Could not request a player roll.')
  try {
    const content = resultCard({
      title: 'Roll requested · ' + user.name,
      outcome: before.r.names[m.pc] + ' · ' + m.kind,
      lines: series ? plan.notes : [plan.test.skill + ' ' + plan.test.rating + '%', ...plan.notes],
    })
    if (
      !(await ChatMessage.create({
        content,
        flags: { [id]: { tacticRequest: { ref: call.ref, combat: combat.id } } },
      }))
    )
      throw Error('Could not post the request.')
  } catch (e) {
    if (currentCall(combat)?.ref === call.ref)
      await combat.update({ [callKey]: prior ? JSON.stringify(prior) : '' })
    throw e
  }
}
async function rollTactic(combat, ref) {
  const before = read(combat)
  const call = validateCall(combat, before, ref, game.user)
  if (submitted(call)) throw Error('This test has already been rolled. Await GM review.')
  if (!['public', 'ic'].includes(game.settings.get('core', 'messageMode')))
    throw Error('Select Public to roll for the squad.')
  if (call.series) return rollWar(combat, before, call)
  const m = { ...call.order, edge: false, pay: false }
  const s = before.r.pc[m.pc]
  const p = tacticPlan(before.f, before.r, m)
  const risk = p.net > 0 && p.net < 3 && s.stress < 4
  const pay = p.net < 0 && p.net > -3 && s.stress < 2
  if (!p.fixed && (risk || pay)) {
    const yes = await Dialog().confirm({
      window: { title: 'Choose how to roll' },
      content: risk
        ? '<p>Risk one stress to use the Edge?</p>'
        : '<p>Take one stress to cancel the Snag?</p>',
      rejectClose: true,
    })
    if (yes) m[risk ? 'edge' : 'pay'] = true
  } else if (
    p.fixed &&
    !(await Dialog().confirm({
      window: { title: 'Confirm stress risk' },
      content: resultCard({ title: p.fixed, outcome: 'Risk one stress to roll?', lines: p.notes }),
    }))
  )
    return
  check(combat, before)
  validateCall(combat, before, ref, game.user)
  const plan = tacticPlan(before.f, before.r, m)
  const { roll, dice, first } = await testRoll(s, plan.test, plan.mode, 'public')
  const result = tacticResult(before.f, before.r, m, dice, first)
  check(combat, before)
  validateCall(combat, before, ref, game.user)
  if (
    !(await postRoll(
      roll,
      {
        speaker: ChatMessage.getSpeaker({
          actor: actorAt(combat, m.pc),
          token: member(combat, m.pc),
        }),
        content: resultCard(result, true),
        flags: {
          [id]: {
            tacticRoll: {
              combat: combat.id,
              ref,
              edge: m.edge,
              pay: m.pay,
              summary: resultCard(result),
            },
          },
        },
      },
      'public',
    ))
  )
    throw Error('No roll posted.')
}
async function confirmTactic(combat, before, result) {
  const routed = result.fight.opening?.endsWith(' routed')
  const title = routed ? 'Confirm retreat and review the objective' : 'Apply player roll?'
  const content =
    resultCard(result) +
    (routed
      ? '<p>Routed soldiers go to Reserve. Fleeing enemies may be pursued. Only the encounter’s victory conditions determine success.</p>'
      : '')
  if (
    !(await Dialog().confirm({
      window: { title },
      content,
      yes: { label: routed ? 'Confirm rout' : 'Apply result' },
    }))
  )
    return false
  check(combat, before)
  return true
}
async function reviewTactic(message) {
  const ask = message.getFlag(id, 'tacticRoll')
  const combat = game.combats.get(ask.combat)
  if (!game.user.isGM || !combat || message.blind || message.whisper.length)
    throw Error('Expired player roll.')
  const before = read(combat)
  requireOpening(before.f, before.r)
  const call = validateCall(combat, before, ask.ref, message.author)
  const firstReply = submitted(call)
  if (firstReply && firstReply !== message) throw Error('Use the first roll for this request.')
  if (call.series) return reviewWar(combat, before, call, message)
  const m = { ...call.order, edge: ask.edge === true, pay: ask.pay === true }
  const plan = tacticPlan(before.f, before.r, m)
  const { dice, first } = reviewedDice(message, plan.mode)
  const result = tacticResult(before.f, before.r, m, dice, first)
  const content = resultCard(result)
  if (ask.summary !== content) throw Error('The proposed roll changed.')
  if (!(await confirmTactic(combat, before, result))) return
  validateCall(combat, before, ask.ref, message.author)
  await commit(combat, before, result)
  await message.update({ content, ['flags.' + id + '.-=tacticRoll']: null })
}

// Replay a GM order with the public dice already accepted. Stop as soon as a
// player owes another roll. No intermediate actor, combat or calendar writes.
async function askRetry(dice, pc, label) {
  return !!(await Dialog().confirm({
    window: { title: 'Stubborn · failed ' + label },
    content:
      '<p>Rolled ' +
      dice.join(' / ') +
      '. Take 1 stress to retry? Keep the new result and all original costs.</p>',
    yes: { label: 'Retry' },
    no: { label: 'Keep failure' },
    rejectClose: true,
  }))
}
async function warStep(combat, before, series) {
  const { cmd, order, rows } = series
  const { f, r } = before
  const pending = {}
  let index = 0
  const draw = async (count, faces = 100, { pc = order.affected, label } = {}) => {
    if (!pc || !Object.hasOwn(r.pc, pc))
      throw Error('Choose the most affected soldier for Company and NPC dice.')
    const player = order.rollers[pc]
    const user = game.users.get(player)
    if (!user || user.isGM || !actorAt(combat, pc).testUserPermission(user, 'OWNER'))
      throw Error('Check player ownership for ' + r.names[pc] + '.')
    const step = { pc, player, label, formula: count ? count + 'd' + faces : 'Stubborn' }
    if (index === rows.length) {
      pending.step = step
      throw pending
    }
    const row = rows[index++]
    if (
      !same(row.step, step) ||
      (count
        ? row.dice.length !== count
        : typeof row.retry !== 'boolean' || row.dice.length !== 0) ||
      row.dice.some((x) => !Number.isInteger(x) || x < 1 || x > faces)
    )
      throw Error('The requested roll changed. Review the encounter.')
    return count ? row.dice : row.retry
  }
  const retry = (dice, pc, label) =>
    draw(0, 0, { pc, label: 'Retry ' + label + ' for 1 stress? · ' + dice.join(' / ') })
  try {
    const result = await (cmd === 'siege' ? siege : battle)(f, r, order, draw, retry)
    if (index !== rows.length) throw Error('The requested roll changed.')
    return { result }
  } catch (e) {
    if (e !== pending) throw e
    return pending
  }
}
async function requestWar(combat, before, series, step, prior) {
  const { pc, player, label, formula } = step
  const notes = [formula]
  if (series.rows.length)
    notes.push(
      'Previous rolls · ' +
        series.rows.map((x) => x.step.label + ' ' + x.dice.join(' / ')).join(' · '),
    )
  return requestTactic(
    combat,
    before,
    { pc, player, kind: label },
    { notes },
    { ...series, step },
    prior,
  )
}
async function rollWar(combat, before, call) {
  const { step } = call.series
  const choice = step.formula === 'Stubborn'
  const retry = choice
    ? await askRetry(call.series.rows.at(-1).dice, step.pc, 'skill test')
    : undefined
  const roll = choice
    ? null
    : await new foundry.dice.Roll(step.formula).evaluate({ allowInteractive: true })
  check(combat, before)
  validateCall(combat, before, call.ref, game.user)
  if (submitted(call)) throw Error('Already rolled. Await GM review.')
  const content = resultCard(
    {
      title: before.r.names[step.pc],
      outcome: step.label,
      lines: [
        choice
          ? retry
            ? 'Retry · +1 stress'
            : 'Keep failure'
          : step.formula + ' · ' + values(roll).join(' / '),
      ],
    },
    true,
  )
  if (
    !(await postRoll(
      roll,
      {
        speaker: ChatMessage.getSpeaker({
          actor: actorAt(combat, step.pc),
          token: member(combat, step.pc),
        }),
        content,
        flags: { [id]: { tacticRoll: { ref: call.ref, combat: combat.id, war: true, retry } } },
      },
      'public',
    ))
  )
    throw Error('No roll posted.')
}
async function reviewWar(combat, before, call, message) {
  const { step, rows, order, cmd } = call.series
  const choice = step.formula === 'Stubborn'
  const retry = message.getFlag(id, 'tacticRoll').retry
  if (
    choice
      ? message.rolls.length || typeof retry !== 'boolean'
      : message.rolls.length !== 1 || message.rolls[0].formula !== step.formula
  )
    throw Error('The dice do not match this request.')
  const dice = values(message.rolls[0])
  const series = { cmd, order, rows: [...rows, { step, dice, retry }] }
  const next = await warStep(combat, before, series)
  const receipt = resultCard({
    title: before.r.names[step.pc],
    outcome: step.label,
    lines: [
      choice
        ? retry
          ? 'Retry · +1 stress'
          : 'Keep failure'
        : step.formula + ' · ' + dice.join(' / '),
    ],
  })
  const preview = next.result
    ? resultCard(next.result)
    : receipt +
      resultCard({
        title: 'Next roll · ' + before.r.names[next.step.pc],
        outcome: next.step.label,
        lines: [next.step.formula],
      })
  if (
    !(await Dialog().confirm({
      window: {
        title: next.result ? 'Apply player rolls?' : 'Accept roll and request the next test?',
      },
      content: preview,
      yes: { label: next.result ? 'Apply result' : 'Request next roll' },
    }))
  )
    return
  check(combat, before)
  validateCall(combat, before, call.ref, message.author)
  if (next.step) await requestWar(combat, before, series, next.step, call)
  else await commit(combat, before, next.result)
  await message.update({
    content: next.result ? preview : receipt,
    ['flags.' + id + '.-=tacticRoll']: null,
  })
}

async function command(combat, before, cmd, who) {
  if (
    ['rollTactic', 'tactic', 'round', 'finish', 'release', 'ruling', 'war', 'siege'].includes(
      cmd,
    ) &&
    !turn(before.f, before.r).result
  )
    requireOpening(before.f, before.r)
  if (cmd === 'rollTactic') return rollTactic(combat, who)
  if (!game.user.isGM) throw Error('Only the GM can change the round.')
  if (cmd === 'cancelTactic') {
    if (currentCall(combat)?.ref !== who) throw Error('Request changed.')
    return combat.update({ [callKey]: '' })
  }
  const { f, r } = before
  let fight = structuredClone(f)
  clearRestraints(fight, r)
  fight.revision++
  let changes = {},
    remember = true,
    positions
  if (cmd === 'anchor') {
    const { pc, cast } = who
    if (
      !r.pc[pc]?.anchors[cast.index]?.permanent ||
      !['trigger', 'skipTrigger', 'classify'].includes(cast.action) ||
      turn(f, r).result
    )
      throw Error('Review the current permanent anchor.')
    const a = actorAt(combat, pc)
    return sharedSpells.start(combatField(combat, pc, before), a, cast)
  }
  if (cmd === 'ranks') {
    const group = ranks(who)
    if (f.ranks) {
      if (group.foes < f.ranks.wounded.foes || group.allies < f.ranks.wounded.allies)
        throw Error('Include the wounded in the starting totals.')
      Object.assign(group, {
        wounded: f.ranks.wounded,
        last: f.ranks.last,
        resolved: f.ranks.resolved,
      })
    }
    fight.ranks = group.allies || group.foes ? group : null
    fight.last = 'Additional NPCs · ' + group.allies + ' allies · ' + group.foes + ' foes'
    return commit(combat, before, { fight, changes })
  }
  if (cmd === 'losses') {
    if (!turn(f, r).result || !f.ranks || f.ranks.resolved === f.round)
      throw Error('Resolve final losses once, when the encounter ends.')
    fight.last = settleRanks(fight)
    return commit(combat, before, { fight, changes })
  }
  if (cmd === 'tactic') {
    const p = tacticPlan(f, r, who)
    if (currentCall(combat)) throw Error('Review or cancel the pending request first.')
    if (who.player) return requestTactic(combat, before, who, p)
    const { roll, dice, first } = await testRoll(r.pc[who.pc], p.test, p.mode, 'public')
    const result = tacticResult(f, r, who, dice, first)
    result.lines.push('GM roll · solo or table ruling')
    if (result.fight.opening?.endsWith(' routed') && !(await confirmTactic(combat, before, result)))
      return
    if (!(await postRoll(roll, { content: resultCard(result) }, 'public')))
      throw Error('Chat failed.')
    return commit(combat, before, result)
  }
  if (cmd === 'war' || cmd === 'siege') {
    if (currentCall(combat)) throw Error('Review or cancel the pending request first.')
    if (who.rollers) {
      const series = { cmd, order: who, rows: [] }
      if (who.kind === 'roll' && f.war) {
        for (const k of soldiers(f, r))
          if (captureDue(f.war, r.pc[k], k) && !who.rollers[k])
            throw Error('Check player ownership for ' + r.names[k] + '.')
      }
      const next = await warStep(combat, before, series)
      check(combat, before)
      if (next.step) return requestWar(combat, before, series, next.step)
      if (!(await postRoll([], { content: resultCard(next.result) }, 'public')))
        throw Error('Chat failed.')
      return commit(combat, before, next.result)
    }
    const dice = []
    const draw = async (n, faces = 100) => {
      const d = await new foundry.dice.Roll(n + 'd' + faces).evaluate({ allowInteractive: true })
      dice.push(d)
      return values(d)
    }
    const result = await (cmd === 'war' ? battle : siege)(f, r, who, draw, askRetry)
    if (!(await postRoll(dice, { content: resultCard(result) }, 'public')))
      throw Error('Chat failed.')
    return commit(combat, before, result)
  }
  if (cmd === 'goal') return orders(combat.scene, combat)
  if (cmd === 'ruling') return commit(combat, before, referee(f, r, who))
  if (cmd === 'round') return commit(combat, before, advance(f, r))
  if (cmd === 'consciousness') return commit(combat, before, consciousness(f, r, who))
  if (cmd === 'restart') {
    const accept = await Dialog().confirm({
      window: { title: 'Replay this skirmish?' },
      content:
        '<p>Restore starting health, trauma, feats, flaws, skill ratings, marks, gear, spells and token positions? This replaces changes since the encounter began. Chat and field notes stay.</p>',
      yes: { label: 'Replay' },
    })
    if (!accept) return
    const initial = JSON.parse(combat.getFlag(id, 'initial'))
    positions = initial.positions
    changes = initial.actors
    // Older encounters have no snapshot of the newer soldier fields.
    for (const k of Object.keys(r.pc)) {
      changes[k].unconscious ??= false
      changes[k].injuryHistory ??= []
      changes[k].dailyUses ??= []
      changes[k].woundCount ??= 0
      changes[k].actionOwed ??= false
      changes[k].prepared = (changes[k].prepared ?? []).map((p) => ({
        id: p.id,
        details: p.details ?? '',
        focused: p.focused ?? false,
        absorbed: p.absorbed ?? false,
        formula: p.formula ?? '',
      }))
      for (const [key, value] of Object.entries(arcanaDefaults())) changes[k][key] ??= value
      const defaults = serviceDefaults()
      for (const key of [
        'stock',
        'armourId',
        'late',
        'restReady',
        'scarPending',
        'panic',
        'headMinutes',
        'trauma',
        'recovery',
        'stressFloor',
      ])
        changes[k][key] ??= defaults[key]
    }
    for (const k of Object.keys(r.npc))
      changes[k] = {
        effects: [],
        usedSlots: [],
        magicFocus: '',
        fireFocus: '',
        exhausted: false,
        sick: false,
        veiled: false,
        severed: false,
        field: 'ordinary',
        ...changes[k],
      }
    fight = {
      war: null,
      site: null,
      ...start(r, f.goal),
      ranks: f.ranks ? ranks(f.ranks) : null,
      objective: { ...brief(f), result: '' },
      revision: f.revision + 1,
    }
    for (const u of fight.units) {
      u.fieldWound = !!changes[u.id].actionOwed && [2, 3].includes(changes[u.id].damage)
      u.skip = u.fieldWound || (!!r.pc[u.id] && changes[u.id].damage === 1)
      u.seenWounds = changes[u.id].woundCount ?? 0
      const old = unit(f, u.id)
      if (old.token) u.token = old.token
      u.side = initial.sides?.[u.id] ?? side(f, r, u.id)
    }
    remember = false
  } else if (cmd === 'undo') {
    const data = JSON.parse(combat.getFlag(id, 'undo'))
    if (!same(capture(combat, data.old), data.applied))
      throw Error('The affected fields have changed. Use the sheets to make corrections.')
    fight = {
      ...data.fight,
      revision: f.revision + 1,
      last: 'Last action undone. Ignore its chat card.',
    }
    changes = data.old
    return commit(combat, before, { fight, changes, restore: data.receipt }, false)
  } else if (['Victory', 'Defeat', 'Abandoned', 'reopen'].includes(cmd)) {
    fight.objective = { ...brief(f), result: cmd === 'reopen' ? '' : cmd }
    fight.last = fight.objective.name + ' · ' + (fight.objective.result || 'Reopened')
  } else if (cmd === 'award' || cmd === 'deduct') {
    fight.hits = Math.min(999, Math.max(0, f.hits + (cmd === 'award' ? 1 : -1)))
    fight.last = 'GM · ' + fight.hits + ' successes'
  } else if (cmd === 'owed' || cmd === 'served') {
    const u = unit(fight, who)
    const s = r.pc[who]
    if (!u.fieldWound || !s?.actionOwed || u.seenWounds !== s.woundCount)
      throw Error('Review the current wound.')
    u.fieldWound = false
    u.skip = cmd === 'owed'
    if (!u.skip) changes[who] = { actionOwed: false }
    fight.last =
      r.names[who] + (u.skip ? ' · lose the next action' : ' · action already lost in the field')
  } else if (cmd === 'finish') {
    const t = turn(f, r)
    if (!t.canFinish) throw Error('Resolve the remaining attacks first.')
    fight.opening ||= 'checked'
    for (const k of t.waiting) unit(fight, k).spent = true
    fight.last = 'The remaining enemies hold.'
  } else if (cmd === 'release') {
    const u = unit(fight, who)
    if (!u.heldBy) throw Error('This combatant is already free.')
    delete u.heldBy
    fight.last = r.names[who] + ' released.'
  } else if (cmd === 'ready') {
    const u = unit(fight, who)
    u.spent = !u.spent
    if (fight.pending === who) fight.pending = ''
    fight.last = r.names[who] + (u.spent ? ' spent an action.' : ' may act again.')
  } else if (cmd === 'momentum') {
    const key = who === 'opposition' ? 'otherMomentum' : 'momentum'
    fight[key] = !f[key]
    fight.last =
      (key === 'momentum' ? 'Company' : 'Opposition') +
      ' · Momentum ' +
      (fight[key] ? 'gained' : 'spent')
  } else throw Error('Unknown command.')
  await commit(combat, before, { fight, changes }, remember)
  if (positions) {
    // A reset must not walk through intervening stair regions on the way back.
    // In 14.371 displacement tests use the lazy polygon tree even on unviewed floors.
    for (const region of combat.scene.regions ?? []) void region.polygonTree
    const movement = Object.fromEntries(
      positions.map(({ _id, ...point }) => [
        _id,
        { waypoints: [{ ...point, action: 'displace' }] },
      ]),
    )
    await combat.scene.updateEmbeddedDocuments('Token', positions, { animate: false, movement })
  }
}

function resultCard(result, proposal = false, applied = false) {
  const section = document.createElement('section')
  section.className = 'bc-chat'
  const line = (tag, text) => {
    const el = document.createElement(tag)
    el.textContent = text.replaceAll('[[', '［［').replaceAll('@', '＠')
    section.append(el)
  }
  line('small', result.title)
  line('strong', result.outcome)
  for (const s of result.lines) line('div', s)
  if (proposal) line('em', 'Awaiting GM approval. No changes applied yet.')
  if (applied) line('em', 'Applied to the encounter.')
  return section.outerHTML
}
function validateMove(before, m) {
  const { f, r, distances } = before
  requireOpening(f, r)
  if (
    !Object.hasOwn(r.pc, m.pc) ||
    (!Object.hasOwn(r.npc, m.foe) && m.foe !== m.pc) ||
    !['ordinary', 'careful', 'called'].includes(m.stance) ||
    !['damage', 'edge'].includes(m.momentum) ||
    ['pressure', 'edge', 'pay'].some((k) => typeof m[k] !== 'boolean') ||
    (m.context !== undefined &&
      (!Array.isArray(m.context) || new Set(m.context).size !== m.context.length)) ||
    ['enemySnag', 'odd', 'hook', 'trueName'].some(
      (k) => m[k] !== undefined && typeof m[k] !== 'boolean',
    ) ||
    m.distance !== distances[m.pc + ':' + rangeTarget(m)] ||
    (['aid', 'aid-craft'].includes(m.action) && !Object.hasOwn(r.pc, m.patient))
  )
    throw Error('Choose the current combatants and check the distance.')
  const plan = preview(f, r, m)
  if (plan.spell && m.blastId !== plan.magic.id) throw Error('Select a Blast energy.')
  if (plan.errors.length) throw Error(plan.errors.join(' '))
  return plan
}
// A sheet cancellation during a fight is the same shared action as on the board.
export async function cancelInCombat(actor, id) {
  const combat = game.combat
  const pc = keyOf(combat, actor)
  if (!pc) return false
  return lock(async () => {
    const before = read(combat)
    const t = turn(before.f, before.r)
    if (t.result) return false
    if (t.reacting || !t.pcs.includes(pc)) throw Error('Cancel on this soldier’s action.')
    const foe =
      t.targets.find((k) => side(before.f, before.r, k) !== side(before.f, before.r, pc)) ?? pc
    await play(combat, before, {
      ...move,
      pc,
      foe,
      action: 'cancel-' + id,
      distance: before.distances[pc + ':' + foe],
    })
    return true
  })
}
async function play(combat, before, m, verifyTarget) {
  if (m.adjust) checkRuling(m.adjust)
  const plan = validateMove(before, m)
  if (verifyTarget && !plan.attack) throw Error('Choose a weapon attack.')
  const a = actorAt(combat, m.pc)
  if (!a.isOwner) throw Error('Choose a soldier you control.')
  const messageMode = game.settings.get('core', 'messageMode')
  if (!['public', 'ic'].includes(messageMode))
    throw Error(
      'Select Public in Chat to use the shared skirmish. Private rolls are available on the soldier sheet.',
    )
  const { roll, dice, first } = await testRoll(
    before.r.pc[m.pc],
    plan.test,
    plan.mode,
    messageMode,
    plan.aid || plan.magic?.choices.exertion,
  )
  let result = resolve(before.f, before.r, m, dice, false, first)
  let rescue = false
  if (result.offer) {
    rescue = !!(await Dialog().confirm({
      window: { title: 'Failed Power test' },
      content: '<p>Spend 1 stress to direct this Blast at the selected enemy?</p>',
      yes: { label: 'Take 1 stress' },
      no: { label: 'Let it go awry' },
    }))
    if (rescue) result = resolve(before.f, before.r, m, dice, true, first)
  }
  if (verifyTarget) verifyTarget()
  else check(combat, before, m)
  const automatic = plan.standardAttack && autoAttacks() && !!game.users?.activeGM
  const data = {
    speaker: ChatMessage.getSpeaker({ actor: a, token: member(combat, m.pc) }),
    content: resultCard(result, !game.user.isGM),
  }
  if (!game.user.isGM) {
    data.flags = {
      [id]: {
        proposal: {
          combat: combat.id,
          revision: before.f.revision,
          automatic,
          approach: result.approach,
          m,
          rescue,
          summary: resultCard(result),
        },
      },
    }
  }
  const message = await postRoll(roll, data, messageMode)
  if (!message) throw Error('Chat message failed. Nothing was applied.')
  if (game.user.isGM) await commit(combat, before, result, true, m)
  else if (!automatic) ui.notifications.info('Sent to the GM for approval in chat.')
}

// Only the GM can commit. Treat every player card as a request, recompute it from
// the actual Foundry roll and current combatants, and reject stale or altered cards.
async function approve(message, automatic = false) {
  const ask = message.getFlag(id, 'proposal')
  const combat = game.combats.get(ask.combat)
  const before = read(combat)
  const { m } = ask
  if (
    !game.user.isGM ||
    ask.revision !== before.f.revision ||
    message.blind ||
    message.whisper.length ||
    !message.author ||
    !actorAt(combat, m.pc)?.testUserPermission(message.author, 'OWNER')
  )
    throw Error('Expired action or wrong soldier.')
  if (m.adjust) checkRuling(m.adjust, false)
  const plan = validateMove(before, m)
  if (automatic) {
    if (
      !game.user.isActiveGM ||
      !autoAttacks() ||
      combat !== game.combat ||
      !plan.standardAttack ||
      message.author.isGM ||
      member(combat, m.foe).hidden ||
      message.speaker.token !== member(combat, m.pc).id ||
      message.speaker.scene !== combat.scene.id
    )
      return false
  }
  if (plan.test && plan.test.skill !== 'luck') checkApproach(ask.approach)
  if (!plan.defending && !plan.grappling && turn(before.f, before.r).reacting)
    throw Error('GM resolves enemy movement and reloads.')
  if (!plan.test && message.rolls.length) throw Error('This action does not require a roll.')
  const { dice, first } = plan.test ? reviewedDice(message, plan.mode) : { dice: [] }
  const result = resolve(before.f, before.r, m, dice, ask.rescue === true, first)
  if (ask.summary !== resultCard(result))
    throw Error('The action has changed. Check the combatants.')
  const confirm =
    automatic ||
    (await Dialog().confirm({
      window: { title: 'Apply player action?' },
      content: resultCard(result),
      yes: { label: 'Apply result' },
    }))
  if (!confirm) return false
  await commit(combat, before, result, true, m)
  await message.update({
    content: resultCard(result, false, true),
    ['flags.' + id + '.-=proposal']: null,
  })
  return true
}

class SkirmishPanel extends reactWindow(foundry.applications.api.ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'company-skirmish',
    classes: ['bc-window'],
    tag: 'div',
    position: { width: 765, height: 734 },
    window: { title: 'Company skirmish', resizable: true, icon: 'fa-solid fa-shield-halved' },
  }
  async _renderHTML() {
    const combat = this.combat
    const before = read(combat)
    const ids = Object.keys(before.r.names)
    return createElement(BattleSheet, {
      ...before,
      name: combat.name,
      automatic: autoAttacks() && !!game.users?.activeGM,
      gm: game.user.isGM,
      owned: ids.filter((k) => actorAt(combat, k).isOwner),
      images: Object.fromEntries(
        ids.map((k) => [k, member(combat, k).texture.src || actorAt(combat, k).img]),
      ),
      undo: !!combat.getFlag(id, 'undo'),
      delegates: Object.fromEntries(
        ids.map((k) => [
          k,
          (game.users?.contents ?? [])
            .filter((user) => !user.isGM && actorAt(combat, k).testUserPermission?.(user, 'OWNER'))
            .map(({ id, name }) => ({ id, name })),
        ]),
      ),
      call: (() => {
        const c = currentCall(combat)
        if (!c || (!game.user.isGM && game.user.id !== c.player)) return
        return {
          ref: c.ref,
          name: before.r.names[c.order.pc],
          kind: c.order.kind,
          player: game.users.get(c.player)?.name,
          rolled: !!submitted(c),
        }
      })(),
      error,
      open: (k, spells = false) => {
        const a = actorAt(combat, k)
        if (!a.testUserPermission(game.user, 'OBSERVER'))
          return ui.notifications.info('Ask the GM for permission to read this sheet.')
        if (spells && a.type === 'soldier') a.sheet.openSpells = true
        return a.sheet.render({ force: true })
      },
      run: async (cmd, who) =>
        lock(async () => {
          const now = check(combat, before)
          if (typeof cmd === 'string') return command(combat, now, cmd, who)
          const distance = now.distances[cmd.pc + ':' + rangeTarget(cmd)]
          const current = { ...cmd, distance }
          if (cmd.distance !== distance) {
            // A move landed between render and click. Accept only if the
            // selected roll still has the same rules and costs.
            const seen = validateMove(before, cmd)
            const fresh = validateMove(now, current)
            if (
              seen.mode !== fresh.mode ||
              !same(seen.impact, fresh.impact) ||
              !same(seen.reasons, fresh.reasons)
            )
              throw Error('The new range changes this action. Review the updated roll.')
          }
          return play(combat, now, current)
        }),
    })
  }
}
async function show(combat) {
  if (!board || !board.rendered) board = new SkirmishPanel()
  board.combat = combat
  await board.render({ force: true })
}
function refresh() {
  if (board?.rendered && !working) board.render().catch(error)
}
async function lock(job) {
  if (working) throw Error('Finish the current action first.')
  working = true
  try {
    return await job()
  } finally {
    working = false
    refresh()
  }
}
function button(el, label, action) {
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = label
  b.onclick = () => lock(action).catch(error)
  el.append(b)
}
function trackedEncounter(tracker) {
  const scene = globalThis.canvas?.scene
  if (!scene) return
  const viewed = tracker.viewed
  if (viewed?.scene?.id === scene.id && state(viewed) && game.combats.has(viewed.id)) return viewed
  return game.combats.find((c) => c.scene?.id === scene.id && state(c))
}

function openFromTracker(tracker) {
  return lock(async () => {
    const current = trackedEncounter(tracker)
    if (current) return show(current)
    return orders(globalThis.canvas?.scene)
  }).catch(error)
}

export function demonstrationButton(row, enlistSamples) {
  const fight = game.combats.find((c) => state(c) && c.scene?.getFlag(id, 'site') === key)
  button(row, fight ? 'Open Cinder Ford' : 'Set up Cinder Ford', () =>
    fight ? show(fight) : setup(enlistSamples),
  )
}

export function registerEncounter() {
  game.settings.register(id, 'autoApplyAttacks', {
    name: 'Automatically apply player attacks',
    hint: 'The active GM applies verified public weapon attacks from sheets and the encounter board. Other actions, true names and alternative counter weapons still need review.',
    scope: 'world',
    config: true,
    type: Boolean,
    default: false,
    onChange: () => {
      if (!game.ready) return
      refresh()
      refreshSheets()
    },
  })
  // Let Foundry dispatch its own Create Combat action, including in popouts.
  // Only Start encounter in the setup window should create a Combat document.
  CONFIG.ui.combat = class CompanyCombatTracker extends CONFIG.ui.combat {
    _onCombatCreate() {
      return openFromTracker(this)
    }
  }
  CONFIG.Actor.dataModels.npc = EnemyData
  foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, id, NPCSheet, {
    types: ['npc'],
    makeDefault: true,
    label: 'Company NPC',
  })
}

// These badges belong to the canvas only. Token art, names and player
// visibility stay intact and undo/replay rebuild them from the Actor.
const badges = new WeakMap()
function markToken(token) {
  if (token.destroyed) return
  const actor = token.actor
  const status = actor && ['soldier', 'npc'].includes(actor.type) ? tokenStatus(actor.system) : ''
  let badge = badges.get(token)
  if (!badge && !status) return
  if (!badge || badge.destroyed) {
    badge = token.addChild(new PIXI.Graphics())
    badge.eventMode = 'none'
    const text = badge.addChild(
      new PIXI.Text('', {
        fontFamily: 'Arial',
        fontSize: 28,
        fontWeight: 'bold',
        fill: 0xfff8e5,
      }),
    )
    text.anchor.set(0.5)
    badges.set(token, badge)
  }
  badge.visible = !!status
  if (!status) return
  const { width, height } = token.document.getSize()
  badge.position.set(width / 2, height / 2)
  if (badge.name !== status) {
    badge.name = status
    const colour = status === 'Fled' ? 0x84550b : status === 'Unconscious' ? 0x255269 : 0x8b261c
    badge.clear().beginFill(0x120f0e, 0.72).drawCircle(0, 0, 48).endFill()
    badge.lineStyle(2, 0xffe2ac).beginFill(colour).drawRoundedRect(-49, -19, 98, 38, 6).endFill()
    const text = badge.children[0]
    text.text = status === 'Unconscious' ? 'KO' : status.toUpperCase()
    text.scale.set(1)
    text.scale.set(Math.min(1, 87 / text.width))
  }
  badge.scale.set(Math.min(width, height) / 100)
}
const sceneActors = () =>
  new Set([
    ...game.actors.contents,
    ...(globalThis.canvas?.scene?.tokens?.contents ?? []).map((t) => t.actor).filter(Boolean),
  ])
// updateActor receives the new effects. Remember who guides the shot so the active GM
// can release that caster when the shooter rolls on a separate soldier sheet.
const guides = new WeakMap()
// Attacks and spells depend on other tokens as well as the actor being viewed.
// Track rendered sheets without opening sheets or changing their permissions.
const renderedSheets = new WeakMap()
function refreshSheets(except) {
  for (const x of sceneActors()) {
    const sheet = renderedSheets.get(x)
    if (x !== except && sheet?.rendered) sheet.render().catch(error)
  }
}
function rememberGuide(a) {
  const shot = guidedShot(a.system)
  if (shot) guides.set(a, shot.source)
  else guides.delete(a)
}
const rememberGuides = () => sceneActors().forEach(rememberGuide)
Hooks.once('ready', rememberGuides)
Hooks.on('canvasReady', () => {
  rememberGuides()
  ui.actors?.render()
})
Hooks.on('drawToken', markToken)
Hooks.on('refreshToken', markToken)
Hooks.on('renderCombatTracker', (app, html) => {
  const header = html.querySelector('.combat-tracker-header')
  if (!header) return
  const current = trackedEncounter(app)
  const create = header.querySelector('[data-action="createCombat"]')
  if (!current) {
    if (!create) return
    // Foundry uses a full button when empty and a small + when cycling combats.
    if (create.classList.contains('icon')) header.append(create)
    create.className = 'bc-encounter'
    create.removeAttribute('aria-label')
    create.removeAttribute('data-tooltip')
    create.textContent = 'New encounter'
    create.disabled = !globalThis.canvas?.scene
    create.title = create.disabled ? 'Open a scene to start an encounter.' : ''
    return
  }

  create?.remove()
  let open = header.querySelector('.bc-encounter')
  if (!open) {
    open = document.createElement('button')
    open.type = 'button'
    open.className = 'bc-encounter'
    open.onclick = () => openFromTracker(app)
    const title = app.viewed === current && header.querySelector('.encounter-title')
    if (title) title.replaceWith(open)
    else header.append(open)
  }
  open.textContent = 'Open encounter · Round ' + state(current).round
  if (app.viewed !== current) return
  // The Company board handles initiative and rounds. Keep End Combat and
  // tracker settings available. Foundry may refresh the footer on its own.
  html
    .querySelectorAll(
      '[data-action="rollAll"],[data-action="rollNPC"],[data-action="rollInitiative"],[data-action="previousTurn"],[data-action="nextTurn"],[data-action="previousRound"],[data-action="nextRound"]',
    )
    .forEach((b) => (b.hidden = true))
})
export function encounterRequests(message, add) {
  const offer = (label, job, group = false) => add(label, () => lock(job).catch(error), group)
  const request = message.getFlag(id, 'tacticRequest')
  if (request) {
    const combat = game.combats.get(request.combat)
    const call = currentCall(combat)
    if (call && call.ref === request.ref && call.player === game.user.id && !submitted(call))
      offer('Roll ' + call.order.kind, () => rollTactic(combat, call.ref))
    return
  }
  const roll = message.getFlag(id, 'tacticRoll')
  if (game.user.isGM && roll) {
    offer(
      roll.war ? 'Review battle or siege' : 'Review ambush or pursuit',
      () => reviewTactic(message),
      true,
    )
    return
  }
  if (sharedSpells.requests(message, offer)) return
  if (!game.user.isGM) return
  if (message.getFlag(id, 'treatment'))
    offer('Review treatment', () => reviewTreatment(message), true)
  else if (message.getFlag(id, 'proposal')) offer('Review action', () => approve(message), true)
}
Hooks.on('preUpdateCombat', (combat, change, options) => {
  if (state(combat) && ('round' in change || 'turn' in change) && !options.companyRound) {
    ui.notifications.info(
      'Use Open encounter in Combat Encounters to resolve actions in any order.',
    )
    return false
  }
})
Hooks.on('createChatMessage', (message, _options, userId) => {
  if (board && message.getFlag(id, 'tacticRoll')?.combat === board.combat?.id) refresh()
  // Only process new requests on the active GM. Refreshing chat, reconnecting
  // or enabling the option later must never apply a backlog of proposals.
  const ask = message.getFlag(id, 'proposal')
  if (
    !game.user.isActiveGM ||
    !autoAttacks() ||
    ask?.automatic !== true ||
    !userId ||
    userId !== message.author?.id
  )
    return
  return lock(() => approve(message, true)).catch(error)
})
Hooks.on('targetToken', (user) => {
  if (user === game.user && state(game.combat)) refreshSheets()
})
Hooks.on('userConnected', (user) => {
  if (user.isGM && state(game.combat)) {
    refresh()
    refreshSheets()
  }
})
Hooks.on('blackCompanyApproach', () => {
  refresh()
  for (const x of sceneActors()) {
    for (const app of Object.values(x.apps ?? {})) if (app.rendered) app.render()
  }
})
Hooks.on('updateCombat', (c) => {
  if (board?.combat === c) refresh()
  if (state(c)) refreshSheets()
})
Hooks.on('updateActor', (a, changes, options) => {
  for (const token of a.getActiveTokens()) markToken(token)
  if (changes.system?.effects !== undefined || changes.system?.anchors !== undefined)
    refreshSheets(a)
  const guide = guides.get(a)
  rememberGuide(a)
  if (game.user.isActiveGM && !options.companyAction && changes.system) {
    if (guide && changes.system.stock && changes.system.effects && !guides.has(a)) {
      const owner = [...sceneActors()].find((x) => (x.uuid ?? x.id) === guide)
      if (owner && owner !== a && (owner.system.focus?.id ?? owner.system.magicFocus) === 'force') {
        const update =
          owner.type === 'soldier'
            ? { 'system.focus': { id: '', details: '' }, 'system.resilientFocus': false }
            : { 'system.magicFocus': '' }
        owner.update(update).catch(error)
      }
    }
    if (changes.system.focus !== undefined || changes.system.magicFocus !== undefined) {
      for (const x of sceneActors()) {
        const rows = x?.system?.effects
        if (!rows?.length) continue
        const effects = rows.filter(
          (e) =>
            e.duration !== 'Concentration' ||
            e.source !== (a.uuid ?? a.id) ||
            e.id === (a.system.focus?.id ?? a.system.magicFocus),
        )
        if (effects.length !== rows.length) {
          const update = { 'system.effects': effects }
          if (x.type === 'soldier') {
            const { stock } = crumble(
              x.system.toObject(),
              rows.filter((e) => !effects.includes(e)),
            )
            if (stock) update['system.stock'] = stock
          }
          x.update(update, { companyAction: true }).catch(error)
        }
      }
    }
    for (const combat of game.combats) {
      if (!state(combat) || !combat.combatants.some((c) => c.actorId === a.id)) continue
      const changed = defeated(combat)
      if (changed.length) combat.updateEmbeddedDocuments('Combatant', changed).catch(error)
    }
  }
  if (board?.combat?.combatants.some((c) => c.actorId === a.id)) refresh()
  if (
    a.type === 'npc' &&
    state(game.combat) &&
    changes.system &&
    changes.system.effects === undefined &&
    changes.system.anchors === undefined
  )
    refreshSheets(a)
})
Hooks.on('updateToken', (token) => {
  if (state(game.combat) && token.parent === game.combat.scene) refreshSheets()
  if (token.parent === board?.combat?.scene) refresh()
})
Hooks.on('moveToken', (token, movement) => {
  // Reconcile any path segments or interrupted movements after the animation.
  movement.animation.ended
    .then(() => {
      if (token.parent === board?.combat?.scene) refresh()
    })
    .catch(error)
})
Hooks.on('createCombat', (c) => {
  if (state(c)) {
    ui.actors?.render()
    refreshSheets()
  }
})
Hooks.on('deleteCombat', (c) => {
  if (board?.combat === c) {
    board.close()
    board = null
  }
  if (state(c)) {
    ui.actors?.render()
    refreshSheets()
  }
})

// Use the same roster for preview, live rolls and GM re-evaluation. Out of battle
// the actor UUID distinguishes the base NPC from each independent token.
function combatField(combat, self, before = read(combat)) {
  return {
    ...before,
    combat: true,
    encounter: combat.id,
    doc: combat,
    self,
    get: (k) => actorAt(combat, k),
  }
}
function magicField(a, user = game.user) {
  const combat = game.combat
  if (inCombat(a)) return combatField(combat, keyOf(combat, a))
  const actors = new Map()
  const add = (x) => {
    if (
      !x ||
      (!x.system?.enlistment && x.type !== 'npc') ||
      (!user.isGM && !x.testUserPermission?.(user, 'OBSERVER') && x !== a)
    )
      return
    actors.set((x.uuid ?? x.id).replaceAll('.', '_'), x)
  }
  add(a)
  for (const x of game.actors?.contents ?? []) if (!inCombat(x)) add(x)
  for (const t of globalThis.canvas?.scene?.tokens?.contents ?? [])
    if (!t.actorLink && (user.isGM || !t.hidden) && t.actor && !inCombat(t.actor)) add(t.actor)
  const r = roster([...actors].map(([k, x]) => [k, { actor: x, name: x.token?.name ?? x.name }]))
  return {
    r,
    distances: {},
    f: start(r),
    combat: false,
    self: [...actors].find(([, x]) => x === a)?.[0],
    get: (k) => actors.get(k),
  }
}
function verifyField(field, a, user) {
  const now = magicField(a, user)
  if (!same(now.f, field.f) || !same(now.r, field.r) || !same(now.distances, field.distances))
    throw Error('The spell participants or range changed. Check the sheets.')
}
async function saveSpell(field, a, result, user) {
  verifyField(field, a, user)
  if (field.combat) return commit(field.doc, field, result)
  return withApproach(result.approach, async () => {
    const rollback = []
    try {
      for (const [k, p] of Object.entries(result.changes)) {
        const x = field.get(k)
        const s = field.r.pc[k] ?? field.r.npc[k]
        const { approach, ...original } = s
        if (!same(original, x.system.toObject())) throw Error('Participant changed during casting.')
        const data = Object.fromEntries(Object.entries(p).map(([key, v]) => ['system.' + key, v]))
        const old = Object.fromEntries(
          Object.keys(p).map((key) => ['system.' + key, foundry.utils.getProperty(s, key)]),
        )
        if (Object.keys(p).length) {
          if (!(await x.update(data, { companyAction: true })))
            throw Error('Unable to update ' + x.name)
          rollback.unshift([x, old])
        }
      }
    } catch (e) {
      for (const [x, old] of rollback) await x.update(old, { companyAction: true })
      throw e
    }
  })
}
export function arcane(sheet) {
  renderedSheets.set(sheet.actor, sheet)
  const a = sheet.actor,
    view = magicField(a)
  return {
    ...view,
    gm: game.user.isGM,
    run: (m) =>
      lock(async () => {
        if (!sheet.isEditable) throw Error('Choose a sheet you own.')
        m = { ...m, choices: publicChoices(m.choices) }
        const mode = game.settings.get('core', 'messageMode')
        const secret = m.action === 'prophecy'
        if (!secret && !['public', 'ic'].includes(mode))
          throw Error('Choose Public for shared spell effects. Private casts are manual.')
        if (game.user.isGM && ['permanent', 'sever'].includes(m.action)) {
          const ok = await Dialog().confirm({
            window: {
              title: m.action === 'sever' ? 'Sever magical power?' : 'Make the anchor permanent?',
            },
            content:
              m.action === 'sever'
                ? '<p>This permanently prevents the selected sorcerer from casting or assisting.</p>'
                : '<p>Spend 10 Power permanently? ' +
                  (m.shares ?? [])
                    .map(
                      (cost, j) =>
                        foundry.utils.escapeHTML(
                          view.r.names[[view.self, ...(m.choices.assistants ?? [])][j]] ?? '',
                        ) +
                        ' −' +
                        Number(cost),
                    )
                    .join(' · ') +
                  '</p>',
            yes: { label: 'Confirm' },
          })
          if (!ok) return
        }
        const field = magicField(a)
        if (secret || ['end', 'focus', 'stop'].includes(m.action)) verifyField(view, a, game.user)
        checkApproach(view.r.pc[view.self]?.approach, field.r.pc[field.self]?.approach ?? null)
        if (
          ['trigger', 'skipTrigger', 'classify', 'item', 'improve', 'permanent', 'work'].includes(
            m.action,
          ) &&
          !same(field.r.pc[field.self]?.anchors, view.r.pc[view.self]?.anchors)
        )
          throw Error('The anchors changed. Review the remaining spells before using one.')
        if (
          (m.action === 'clearBlend' || m.choices?.spend?.blend) &&
          !same(field.r.pc[field.self]?.blends, view.r.pc[view.self]?.blends)
        )
          throw Error('The blend changed. Review the pending castings.')
        if (
          ['trigger', 'item', 'skipTrigger'].includes(m.action) &&
          field.combat &&
          field.f.revision !== view.f.revision
        )
          throw Error('Check the current round and trigger again.')
        if (m.choices?.structure && field.f.revision !== view.f.revision)
          throw Error('Review the current siege position before casting.')
        if (!same(field.distances, view.distances)) {
          if (sheet.rendered) await sheet.render()
          throw Error('A token moved. Review the refreshed range and affected targets.')
        }
        if (field.self !== view.self) throw Error('Reopen the sheet after the battle changes.')
        await sharedSpells.start(field, a, m, mode)
        if (sheet.rendered) await sheet.render()
      }),
  }
}

const sharedSpells = spellFlow({
  save: saveSpell,
  verify: verifyField,
  card: resultCard,
  fieldFor(series, author) {
    const doc = series.combat ? game.combats.get(series.combat) : null
    const a = doc
      ? actorAt(doc, series.self)
      : [
          ...game.actors.contents,
          ...(globalThis.canvas?.scene?.tokens?.contents ?? []).map((t) => t.actor),
        ].find((x) => x && (x.uuid ?? x.id) === series.caster)
    if (!a || (a.uuid ?? a.id) !== series.caster) throw Error('Expired spell request.')
    const field = magicField(a, author)
    if (field.self !== series.self || (field.doc?.id ?? '') !== series.combat)
      throw Error('Spell no longer current.')
    return field
  },
})
