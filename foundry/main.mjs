import { snapshot, checkApproach, withApproach, checkRuling } from './approach.mjs'
import { registerTable, tableButton } from './table.mjs'
import { registerItems, issueItem } from './item-sheet.mjs'
import { registerSquad, squadButton } from './squad-actions.mjs'
import { strengthLocked } from './service'
import { absorb, floor, crumble, sick } from './arcana'
import { campaign, expend } from './campaign-actions.mjs'
import { chooseExtra, testRoll, postRoll, reviewedDice } from './rolls.mjs'
import { createElement } from 'react'
import {
  arcane,
  inCombat,
  checkSheetAttack,
  openEncounter,
  reactWindow,
  directory,
  registerEncounter,
  cancelInCombat,
} from './encounter.mjs'
import { interrupt, magicTest, resolveMagic, publicChoices } from './sorcery'
import { recruitmentButton, recruitSheet, privateRecord, soldierData } from './recruitment.mjs'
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
      questionsLeft: counter(15),
      fireFocus: new StringField({ initial: '', nullable: false }),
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
      debts: new ArrayField(new ObjectField(), { initial: [] }),
      savingsPeriods: counter(999999),
      stock: new ArrayField(new ObjectField(), { initial: [] }),
      wallet: new ArrayField(counter(9999999), { initial: [] }),
      serviceFeats: new ArrayField(new ObjectField(), { initial: [] }),
      serviceFlaws: new ArrayField(new ObjectField(), { initial: [] }),
      seasoned: flag(),
      learned: new ArrayField(new StringField(), { initial: [] }),
      languages: new ArrayField(new StringField(), { initial: [] }),
      honours: new ArrayField(new StringField(), { initial: [] }),
      review: new ArrayField(new ObjectField(), { initial: [] }),
      squadSession: counter(999999),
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
      actionOwed: flag(),
      notes: new StringField({ initial: '', required: true, nullable: false }),
    }
  }
}

const error = (e) =>
  ui.notifications.error(
    foundry.utils.escapeHTML(e.message || 'The action could not be completed.'),
  )
const demonstrationsEnabled = () => game.user.isGM && game.settings.get(id, 'demonstrationContent')
function soldierImports() {
  const actions = []
  if (demonstrationsEnabled()) actions.push(['Add Stitch', 'stitch'], ['Add Flint', 'flint'])
  actions.push(['Import soldier', false])
  return actions
}

let importing = false
async function enlist(sample, emptyActor, silent = false) {
  if (!game.user.isGM || importing || (sample && !demonstrationsEnabled())) return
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
      const data = soldierData(soldier)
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
      const recruit = recruitSheet(this.actor)
      if (recruit) return recruit
      return createElement(
        'div',
        { className: 'bc-paper bc-empty' },
        createElement('h2', null, 'Awaiting enlistment'),
        game.user.isGM && !this.actor.pack && !this.actor.isToken
          ? createElement(
              'div',
              null,
              soldierImports().map(([name, sample]) =>
                createElement(
                  'button',
                  { key: name, type: 'button', onClick: () => enlist(sample, this.actor) },
                  name,
                ),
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
      privateRecord: privateRecord(this.actor),
      live: snapshot(this.actor),
      campaign: campaign(this),
      arcane: arcane(this),
      editable: this.isEditable,
      update: (changes, hit) => this.save(changes, hit),
      combat: inCombat(this.actor),
      openEncounter: () => openEncounter(this.actor),
      roll: (key, mode, opts) => this.test(key, mode, opts),
      magic: (request) => this.magic(request),
      error,
    })
  }

  async _onDropItem(event, item) {
    if (item.type !== 'equipment') return super._onDropItem(event, item)
    return issueItem(this, item)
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
    if (hit || changes.unconscious || changes.damage > s.damage) changes = interrupt(s, changes)
    if (changes.effects)
      Object.assign(
        changes,
        crumble(
          s,
          s.effects.filter(
            (e) =>
              !changes.effects.some(
                (x) =>
                  x.id === e.id &&
                  x.source === e.source &&
                  x.casting === e.casting &&
                  x.item === e.item,
              ),
          ),
          changes.stock,
        ),
      )
    absorb(s, changes)
    const patch = Object.fromEntries(Object.entries(changes).map(([k, v]) => ['system.' + k, v]))
    if (Object.keys(patch).length && !(await this.actor.update(patch)))
      throw Error('Could not save changes to this soldier. Check the sheet.')
  }

  async test(key, mode, opts = {}, review) {
    checkRuling(opts.ruling, !review && game.user?.isGM)
    if (!this.isEditable) throw Error('Only an owner can roll for this soldier.')
    const s = snapshot(this.actor)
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
    checkSheetAttack(this.actor, test)
    const messageMode = review ? 'public' : game.settings.get('core', 'messageMode')
    const { roll, dice, first } = review
      ? reviewedDice(review, mode)
      : await testRoll(s, test, mode, messageMode)
    const result = resolveTest(s, test, mode, dice, net, first)
    if (opts.ruling !== undefined) result.hints.push('GM ruling · net ' + net)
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
    await this.post(
      s,
      roll,
      messageMode,
      card(test, mode, { ...result, changes }, manual),
      changes,
      test,
      { key, mode, opts },
      review,
    )
  }

  async magic(request, review) {
    request = { ...request, choices: publicChoices(request.choices) }
    checkRuling(request.choices.ruling, !review && game.user?.isGM)
    if (!this.isEditable) throw Error('Only an owner can cast spells.')
    const s = snapshot(this.actor)
    const { test, mode } = magicTest(s, request)
    if (review && test?.skill !== 'power') throw Error('Expected a Power test.')
    if (request.action === 'cancel' && (await cancelInCombat(this.actor, request.id))) return true
    const messageMode = review ? 'public' : game.settings.get('core', 'messageMode')
    const manual = !['public', 'ic'].includes(messageMode)
    const { roll, dice, first } = review
      ? reviewedDice(review, mode)
      : await testRoll(s, test, mode, messageMode, request.choices.exertion)
    let result = resolveMagic(s, request, dice, false, first)
    // A blind roll must reveal neither the die nor its parity to the caster.
    if (messageMode !== 'blind' && result.odd && !result.augmented) {
      if (review) throw Error('Missing unstable-field allocation.')
      request = { ...request, bonus: await chooseExtra(s, request, result.odd) }
      result = resolveMagic(s, request, dice, false, first)
    }
    let saved = false
    if (result.offer && !manual) {
      saved = review
        ? review.getFlag(id, 'skillTest').saved === true
        : await foundry.applications.api.DialogV2.confirm({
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
    await this.post(
      s,
      roll,
      messageMode,
      block.outerHTML,
      result.changes,
      test,
      { request, saved },
      review,
    )
    return !manual
  }

  async post(before, roll, messageMode, content, changes, test, order, review) {
    const shared = ['public', 'ic'].includes(messageMode)
    const ticket = test && test.skill !== 'luck' ? before.approach : undefined
    const a = this.actor
    const actor = a.uuid ?? a.id
    const stamp = a._stats?.modifiedTime ?? 0
    const save = async () => {
      checkSheetAttack(a, test)
      if (JSON.stringify(snapshot(a)) !== JSON.stringify(before))
        throw Error('The soldier changed during the action. Check chat and apply changes manually.')
      await withApproach(ticket, () => this.save(changes))
    }
    if (review) {
      const ask = review.getFlag(id, 'skillTest')
      if (!ticket || !ask || !game.user.isGM || stamp !== ask.stamp || ask.content !== content)
        throw Error('The skill test changed.')
      if (
        !(await foundry.applications.api.DialogV2.confirm({
          window: { title: 'Apply skill test and use the approach?' },
          content,
        }))
      )
        return
      if (!a.testUserPermission(review.author, 'OWNER')) throw Error('Ownership changed.')
      await save()
      await review.update({ content, ['flags.' + id + '.-=skillTest']: null })
      return
    }
    const data = {
      speaker: ChatMessage.getSpeaker({ actor: this.actor, token: this.token }),
      content,
    }
    if (shared && ticket && !game.user.isGM) {
      data.flags = { [id]: { skillTest: { ...order, actor, stamp, content, ticket } } }
      data.content += '<p>Awaiting GM review · previous approach</p>'
    }
    const message = await postRoll(roll, data, messageMode)
    if (!message) throw Error('No chat message was created. The sheet is unchanged.')
    if (shared && !data.flags && (ticket || Object.keys(changes).length)) await save()
  }
}

function skillRequest(message, add) {
  const ask = message.getFlag(id, 'skillTest')
  if (!game.user.isGM || !ask) return
  add('Review skill test', async () => {
    try {
      const a = [
        ...game.actors.contents,
        ...(globalThis.canvas?.scene?.tokens?.contents ?? []).map((t) => t.actor),
      ].find((a) => a && (a.uuid ?? a.id) === ask.actor)
      if (
        message.blind ||
        message.whisper.length ||
        !message.author ||
        !a?.testUserPermission(message.author, 'OWNER') ||
        a.type !== 'soldier'
      )
        throw Error('Expired skill test or changed ownership.')
      checkApproach(ask.ticket)
      if (ask.request) await a.sheet.magic(ask.request, message)
      else await a.sheet.test(ask.key, ask.mode, ask.opts, message)
    } catch (e) {
      error(e)
    }
  })
}
registerTable(skillRequest)

Hooks.once('init', () => {
  game.settings.register(id, 'demonstrationContent', {
    name: 'Enable demonstration content',
    hint: 'Show GM shortcuts for Stitch, Flint and Cinder Ford. Turning this off keeps existing soldiers, scenes and encounters.',
    scope: 'world',
    config: true,
    type: Boolean,
    default: false,
    onChange: () => {
      if (!game.ready || !game.user.isGM) return
      ui.actors?.render()
      for (const app of foundry.applications.instances.values()) {
        if (app instanceof SoldierSheet && app.rendered && !app.actor.system.enlistment)
          app.render().catch(error)
      }
    },
  })
  registerEncounter()
  registerSquad()
  registerItems()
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
  tableButton(row)
  recruitmentButton(row)
  if (game.user.isGM)
    for (const [name, sample] of soldierImports()) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = name
      if (sample) button.className = 'bc-sample'
      button.onclick = () => enlist(sample)
      row.append(button)
    }
  squadButton(row)
  directory(row, demonstrationsEnabled() ? enlist : null)
  if (row.childElementCount) header.append(row)
})
