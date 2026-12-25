import { registerSquad, squadButton } from './squad-actions.mjs'
import { strengthLocked } from './service'
import { absorb, floor, crumble, sick } from './arcana'
import { campaign, expend } from './campaign-actions.mjs'
import { testRoll, postRoll } from './rolls.mjs'
import { createElement } from 'react'
import {
  arcane,
  inCombat,
  reactWindow,
  directory,
  registerEncounter,
  cancelInCombat,
} from './encounter.mjs'
import { interrupt, magicTest, resolveMagic } from './sorcery'
import { CompanySheet } from './sheet'
import { skills } from '../src/rules/tables'
import {
  actions,
  conditions,
  sheetPlan,
  incoming,
  injuryRecovery,
  locations,
  modes,
  newSoldier,
  readSoldier,
  resolveTest,
  testBlock,
} from './play'

const id = 'black-company'
const { Hooks } = foundry.helpers
const { Actor, ChatMessage } = foundry.documents
const { BooleanField, NumberField, SchemaField, ObjectField, StringField, ArrayField } =
  foundry.data.fields
const flag = () => new BooleanField({ initial: false, required: true, nullable: false })
const counter = (max, min = 0, initial = min) =>
  new NumberField({ required: true, nullable: false, integer: true, min, max, initial })
const fields = (keys, make) => new SchemaField(Object.fromEntries(keys.map((key) => [key, make()])))

const held = (extra = {}) =>
  new SchemaField({
    ...extra,
    id: new StringField({ initial: '', required: true, nullable: false }),
    details: new StringField({ initial: '', required: true, nullable: false }),
  })

class SoldierData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      effects: new ArrayField(new ObjectField(), { initial: [] }),
      magnitude: counter(4),
      field: new StringField({ initial: 'ordinary', nullable: false }),
      veiled: flag(),
      severed: flag(),
      battleEdge: flag(),
      anchors: new ArrayField(new ObjectField(), { initial: [] }),
      blends: new ArrayField(new ObjectField(), { initial: [] }),
      resilience: counter(4),
      resilientFocus: flag(),
      spirit: new StringField({ initial: '', nullable: false }),
      drainedPower: counter(99),
      drainedStrength: counter(99),
      guilt: flag(),
      enlistment: new ObjectField({ required: true, nullable: true, initial: null }),
      skills: fields(
        skills,
        () => new SchemaField({ rating: counter(99, 1, 30), advancement: flag() }),
      ),
      conditions: fields(conditions, flag),
      armourId: new StringField({ initial: '', nullable: false }),
      stock: new ArrayField(new ObjectField(), { initial: [] }),
      wallet: new ArrayField(counter(9999999), { initial: [] }),
      serviceFeats: new ArrayField(new ObjectField(), { initial: [] }),
      serviceFlaws: new ArrayField(new ObjectField(), { initial: [] }),
      seasoned: flag(),
      learned: new ArrayField(new StringField(), { initial: [] }),
      languages: new ArrayField(new StringField(), { initial: [] }),
      honours: new ArrayField(new StringField(), { initial: [] }),
      review: new ArrayField(new ObjectField(), { initial: [] }),
      sessions: counter(999999),
      sessionAwards: new ArrayField(flag(), { initial: [] }),
      stressFloor: counter(4),
      trauma: new StringField({ initial: '', nullable: false }),
      recovery: new StringField({ initial: '', nullable: false }),
      panic: flag(),
      late: flag(),
      scarPending: flag(),
      headMinutes: counter(10),
      restReady: flag(),
      days: counter(999999),
      weakenedDays: counter(29),
      dailyUses: new ArrayField(new StringField(), { initial: [] }),
      spent: new ArrayField(new StringField(), { initial: [] }),
      prepared: new ArrayField(
        held({
          focused: flag(),
          absorbed: flag(),
          formula: new StringField({ initial: '', nullable: false }),
        }),
        { initial: [] },
      ),
      focus: held(),
      stress: counter(5),
      damage: counter(5),
      unconscious: flag(),
      dyingSuccess: counter(3),
      dyingFailure: counter(3),
      infection: flag(),
      treated: flag(),
      worn: flag(),
      shield: flag(),
      injuries: new ArrayField(new StringField({ choices: locations }), { initial: [] }),
      injuryHistory: new ArrayField(new StringField({ choices: locations }), { initial: [] }),
      woundCount: counter(Number.MAX_SAFE_INTEGER),
      notes: new StringField({ initial: '', required: true, nullable: false }),
    }
  }
}

const error = (e) =>
  ui.notifications.error(
    foundry.utils.escapeHTML(e.message || 'The action could not be completed.'),
  )
let importing = false
async function enlist(sample, emptyActor, silent = false) {
  if (!game.user.isGM || importing) return
  importing = true
  try {
    let raw
    if (sample) {
      const response = await fetch(
        foundry.utils.getRoute('systems/black-company/' + sample + '.json'),
      )
      if (!response.ok) throw Error('Cannot load the bundled soldier.')
      raw = await response.text()
    } else {
      const file = await new Promise((resolve) => {
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = '.json,application/json'
        input.onchange = () => resolve(input.files?.[0])
        input.oncancel = () => resolve(null)
        input.click()
      })
      if (!file) return
      if (file.size > 512000) throw Error('Select a single soldier export under 500 KB.')
      raw = await file.text()
    }
    const soldier = readSoldier(raw)
    let actor = game.actors.find(
      (a) => a.type === 'soldier' && a.system.enlistment?.soldierId === soldier.soldierId,
    )
    if (actor) {
      if (silent) return actor
      ui.notifications.info(
        'Already enlisted. Opening the existing soldier with all play changes intact.',
      )
    } else {
      const img = 'systems/black-company/' + (soldier.spells.length ? 'sorcerer.svg' : 'mark.svg')
      const data = {
        name: soldier.nickname,
        type: 'soldier',
        system: newSoldier(soldier),
        img,
        prototypeToken: {
          actorLink: true,
          name: soldier.nickname,
          texture: { src: img },
        },
      }
      if (emptyActor) {
        if (emptyActor.system.enlistment) throw Error('This soldier is already enlisted.')
        actor = await emptyActor.update(data)
      } else actor = await Actor.create(data, { renderSheet: false })
    }
    if (silent) return actor
    if (actor) await actor.sheet.render({ force: true })
  } catch (e) {
    error(e)
  } finally {
    importing = false
  }
}

function chatCard() {
  const block = document.createElement('section')
  block.className = 'bc-chat'
  const line = (tag, content) => {
    const row = document.createElement(tag)
    row.textContent = content.replaceAll('[[', '［［').replaceAll('@', '＠')
    block.append(row)
  }
  return { block, line }
}

function card(test, mode, result, manual) {
  const { block, line } = chatCard()
  line('small', test.name + ' · ' + test.skill + ' ' + test.rating + '% · ' + modes[mode])
  line('strong', result.outcome + ' · ' + result.dice[result.kept])
  if (result.dice.length > 1)
    line('div', 'Rolled ' + result.dice.join(' and ') + '. Kept ' + result.dice[result.kept] + '.')
  for (const hint of result.hints) line('div', hint)
  if ('stress' in result.changes) line('div', 'Stress now · ' + result.changes.stress)
  if (Object.keys(result.changes).some((k) => k.endsWith('.advancement')))
    line('div', 'Advancement · ' + test.skill)
  if (manual && Object.keys(result.changes).length)
    line('em', 'Private roll. Apply these changes by hand.')
  return block.outerHTML
}

class SoldierSheet extends reactWindow(foundry.applications.sheets.ActorSheetV2) {
  static name = 'CompanySoldierSheet'
  static DEFAULT_OPTIONS = {
    tag: 'div',
    classes: ['bc-window'],
    position: { width: 760, height: 706 },
    window: { resizable: true, icon: 'fa-solid fa-book-skull' },
    viewPermission: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER,
  }

  async _renderHTML() {
    const s = this.actor.system
    if (!s.enlistment) {
      return createElement(
        'div',
        { className: 'bc-paper bc-empty' },
        createElement('h2', null, 'Awaiting enlistment'),
        game.user.isGM && !this.actor.pack && !this.actor.isToken
          ? createElement(
              'div',
              null,
              createElement(
                'button',
                { type: 'button', onClick: () => enlist('stitch', this.actor) },
                'Add Stitch',
              ),
              createElement(
                'button',
                { type: 'button', onClick: () => enlist('flint', this.actor) },
                'Add Flint',
              ),
              createElement(
                'button',
                { type: 'button', onClick: () => enlist(false, this.actor) },
                'Import soldier',
              ),
            )
          : 'Ask your GM to import the shared soldier from the Actors directory.',
      )
    }
    const openSpells = this.openSpells
    this.openSpells = false
    return createElement(CompanySheet, {
      openSpells,
      name: this.actor.name,
      live: s.toObject(),
      campaign: campaign(this),
      arcane: arcane(this),
      editable: this.isEditable,
      update: (changes, hit) => this.save(changes, hit),
      combat: inCombat(this.actor),
      roll: (key, mode, opts) => this.test(key, mode, opts),
      magic: (request) => this.magic(request),
      error,
    })
  }

  async save(changes, hit) {
    if (!this.isEditable) throw Error('Only an owner can update this soldier.')
    const s = this.actor.system.toObject()
    if (changes['skills.strength.rating'] > s.skills.strength.rating && strengthLocked(s))
      throw Error('Weakened prevents increasing Strength.')
    if (hit) {
      const result = incoming(s, hit.severity, hit.piercing, hit.die, hit.bypass)
      if (!result.after || s.damage === 5) return
      changes = result.changes
    } else if (changes.damage !== undefined) {
      changes = { ...changes, ...injuryRecovery(s, changes.damage) }
    }
    if (changes.injuries?.includes('Head') && !s.injuries.includes('Head')) {
      changes = { ...changes, unconscious: true }
    }
    if (changes.unconscious === false || changes.unconscious === true) changes.headMinutes = 0
    if (changes.infection === false || (changes.infection !== undefined && s.infection === false))
      changes.late = false
    if (changes.stress !== undefined) {
      if (sick(s) && changes.stress < s.stress && changes.recovery !== 'power')
        throw Error('Sickness prevents stress relief.')
      if (s.recovery === 'hour' && changes.recovery !== 'power')
        throw Error('Use Trauma to recover from Lost.')
      if (changes.stress === 5 && s.stress !== 5)
        throw Error('Roll a trauma test to progress from Broken to Lost.')
      changes.stress = Math.max(
        floor({ ...s, anchors: changes.anchors ?? s.anchors }),
        changes.stress,
      )
    }
    if (hit || changes.unconscious || changes.damage > s.damage)
      changes = interrupt(s, changes, changes.unconscious || changes.damage >= 4)
    if (changes.effects)
      Object.assign(
        changes,
        crumble(
          s,
          s.effects.filter(
            (e) => !changes.effects.some((x) => x.id === e.id && x.source === e.source),
          ),
          changes.stock,
        ),
      )
    absorb(s, changes)
    const patch = Object.fromEntries(Object.entries(changes).map(([k, v]) => ['system.' + k, v]))
    if (Object.keys(patch).length && !(await this.actor.update(patch)))
      throw Error('Could not save changes to this soldier. Check the sheet.')
  }

  async test(key, mode, opts = {}) {
    if (!this.isEditable) throw Error('Only an owner can roll for this soldier.')
    const s = this.actor.system.toObject()
    const base = Object.values(actions(s))
      .flat()
      .find((t) => t.id === key)
    if (!base) throw Error('Choose a current test.')
    const { test, net, plus, minus } = sheetPlan(s, base, {
      ...opts,
      combat: inCombat(this.actor) || !!base.weapon || base.id === 'dodge',
    })
    const reason = testBlock(s, test, mode, net)
    if (reason) throw Error(reason)
    const messageMode = game.settings.get('core', 'messageMode')
    const { roll, dice, first } = await testRoll(s, test, mode, messageMode)
    const result = resolveTest(s, test, mode, dice, net, first)
    if (plus.length) result.hints.push('Edge · ' + plus.join(', '))
    if (minus.length) result.hints.push('Snag · ' + minus.join(', '))
    const manual = !['public', 'ic'].includes(messageMode)
    let changes = { ...result.changes, ...expend(s, test, result) }
    if (s.focus.id && (test.weapon || test.id === 'dodge')) {
      changes = interrupt(s, changes)
      result.hints.push(
        'Concentration ends.' +
          (changes.stress !== result.changes.stress ? ' Relieve ritual stress.' : ''),
      )
    }
    await this.post(s, roll, messageMode, card(test, mode, { ...result, changes }, manual), changes)
  }

  async magic(request) {
    if (!this.isEditable) throw Error('Only an owner can cast spells.')
    const s = this.actor.system.toObject()
    const { test, mode } = magicTest(s, request)
    if (request.action === 'cancel' && (await cancelInCombat(this.actor, request.id))) return true
    const messageMode = game.settings.get('core', 'messageMode')
    const manual = !['public', 'ic'].includes(messageMode)
    const { roll, dice, first } = await testRoll(
      s,
      test,
      mode,
      messageMode,
      request.choices.exertion,
    )
    let result = resolveMagic(s, request, dice, false, first)
    if (result.offer && !manual) {
      const saved = await foundry.applications.api.DialogV2.confirm({
        window: { title: 'Failed Power test' },
        content:
          '<p>Take 1 stress to keep control? Otherwise the spell goes awry and the GM decides its effect.</p>' +
          (request.action === 'prepare' ? '<p>The spell releases now either way.</p>' : ''),
        yes: { label: 'Take 1 stress' },
        no: { label: 'Let it go awry' },
      })
      if (saved) result = resolveMagic(s, request, dice, true, first)
    }
    const { block, line } = chatCard()
    line('small', result.title)
    line('strong', result.outcome)
    for (const text of result.lines) line('div', text)
    if (manual) {
      if (result.offer) line('div', 'May take 1 stress to keep control instead.')
      line('em', 'Private action. Apply changes manually.')
    }
    await this.post(s, roll, messageMode, block.outerHTML, result.changes)
    return !manual
  }

  async post(before, roll, messageMode, content, changes) {
    const data = {
      speaker: ChatMessage.getSpeaker({ actor: this.actor, token: this.token }),
      content,
    }
    const message = await postRoll(roll, data, messageMode)
    if (!message) throw Error('No chat message was created. The sheet is unchanged.')
    if (!['public', 'ic'].includes(messageMode) || !Object.keys(changes).length) return
    // Physical dice or a control decision may leave time for a concurrent edit.
    if (JSON.stringify(this.actor.system.toObject()) !== JSON.stringify(before))
      throw Error('The soldier changed during the action. Check chat and apply changes manually.')
    await this.save(changes)
  }
}

Hooks.once('init', () => {
  registerEncounter()
  registerSquad()
  CONFIG.Actor.dataModels.soldier = SoldierData
  foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, id, SoldierSheet, {
    types: ['soldier'],
    makeDefault: true,
    label: 'Company soldier',
  })
})

Hooks.on('renderActorDirectory', (_app, html) => {
  const header = html.querySelector('.directory-header')
  if (!header || header.querySelector('.bc-enlist')) return
  const row = document.createElement('div')
  row.className = 'bc-enlist'
  if (game.user.isGM)
    for (const [name, sample] of [
      ['Add Stitch', 'stitch'],
      ['Add Flint', 'flint'],
      ['Import soldier', false],
    ]) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = name
      button.onclick = () => enlist(sample)
      row.append(button)
    }
  squadButton(row)
  directory(row, enlist)
  if (row.childElementCount) header.append(row)
})
