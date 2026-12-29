import { createElement as h } from 'react'
import { reactWindow, inCombat } from './encounter.mjs'
import { catalogueImage, missingEquipment, stockCatalogue } from './equipment'
import { equipStock, loot } from './service'

const { StringField, NumberField } = foundry.data.fields
const { Folder, Item } = foundry.documents
const { DialogV2 } = foundry.applications.api
const report = (e) =>
  ui.notifications.error(foundry.utils.escapeHTML(e.message || 'Check the item.'))
class EquipmentData extends foundry.abstract.TypeDataModel {
  prepareDerivedData() {
    // Resolve the original category symbols at display time. No GM migration
    // or re-import is needed, and custom artwork stays on the Item.
    if (this.parent && this.key) this.parent.img = catalogueImage(this.key, this.parent.img)
  }

  static defineSchema() {
    return {
      key: new StringField({
        choices: stockCatalogue.map((x) => x.id),
        initial: null,
        nullable: true,
      }),
      lb: new NumberField({ min: 0, max: 99999, nullable: true, initial: null }),
      notes: new StringField({ initial: '', nullable: false }),
    }
  }
}

class EquipmentSheet extends reactWindow(foundry.applications.sheets.ItemSheetV2) {
  static name = 'CompanyEquipmentSheet'
  static DEFAULT_OPTIONS = {
    tag: 'div',
    classes: ['bc-window'],
    position: { width: 440, height: 550 },
    window: { resizable: true, icon: 'fa-solid fa-sack-xmark' },
  }
  async _renderHTML() {
    const doc = this.item
    const { key, lb, notes } = doc.system
    const profile = stockCatalogue.find((x) => x.id === key)
    const disabled = !this.isEditable
    const save = async (event) => {
      event.preventDefault()
      if (!this.isEditable) return
      const { label, weight, memo } = event.currentTarget.elements
      try {
        await doc.update({
          name: label.value.trim(),
          'system.lb': weight.value === '' ? null : weight.valueAsNumber,
          'system.notes': memo.value,
        })
      } catch (e) {
        report(e)
      }
    }
    return h(
      'form',
      {
        className: 'bc-paper bc-item',
        key: JSON.stringify([doc.name, lb, notes, key]),
        onSubmit: save,
      },
      h(
        'div',
        { className: 'bc-head' },
        h(
          'div',
          { className: 'bc-identity' },
          h('img', { src: doc.img, width: 58, height: 58, alt: '' }),
          h('div', null, h('small', null, profile?.group ?? 'Loose gear'), h('h2', null, doc.name)),
        ),
      ),
      profile &&
        h(
          'section',
          null,
          profile.name !== doc.name && h('strong', null, profile.name),
          h('p', null, profile.detail),
        ),
      h(
        'label',
        null,
        'Item name',
        h('input', {
          name: 'label',
          required: true,
          maxLength: 60,
          defaultValue: doc.name,
          disabled,
        }),
      ),
      h(
        'label',
        null,
        'Unit weight (lb)',
        h('input', {
          name: 'weight',
          type: 'number',
          step: 'any',
          min: 0,
          max: 99999,
          placeholder: 'Set when issued',
          defaultValue: lb ?? '',
          disabled,
        }),
      ),
      h(
        'label',
        null,
        'Notes',
        h('textarea', { rows: 3, name: 'memo', defaultValue: notes, disabled }),
      ),
      h(
        'small',
        null,
        'Drag onto a Soldier sheet to add to stock. Choose quantity and weight before issuing.',
      ),
      !disabled && h('button', { type: 'submit' }, 'Save item'),
    )
  }
}

// An Item is a template. Never embed a parallel, untracked copy in the Actor.
export async function issueItem(sheet, item) {
  try {
    const actor = sheet.actor
    const check = () => {
      if (!sheet.isEditable || !actor.isOwner || !actor.system.enlistment)
        throw Error('Choose an enlisted Soldier you own.')
      if (inCombat(actor)) throw Error('Finish this encounter before issuing equipment.')
      if (!item.testUserPermission(game.user, 'OBSERVER') || item.parent)
        throw Error('Choose a visible template in Items. Use Stores to transfer carried gear.')
    }
    check()
    const { key, lb } = item.system
    const name = stockCatalogue.find((x) => x.id === key)?.name ?? item.name
    const picked = await DialogV2.prompt({
      window: { title: 'Issue equipment' },
      content:
        '<p>' +
        foundry.utils.escapeHTML(name + ' → ' + actor.name) +
        '</p>' +
        '<label>Quantity<input type="number" name="qty" min="1" max="99999" required value="1"></label>' +
        '<label>Unit weight (lb)<input type="number" name="lb" step="any" min="0" max="99999" required value="' +
        (lb ?? '') +
        '"></label>',
      ok: {
        label: 'Add to stock',
        callback: (_e, b) => [b.form.elements.qty.valueAsNumber, b.form.elements.lb.valueAsNumber],
      },
      rejectClose: false,
    })
    if (!Array.isArray(picked)) return null
    check()
    const state = actor.system.toObject()
    const patch = key ? equipStock(state, key, ...picked) : loot(state, name, ...picked)
    await sheet.save(patch)
    ui.notifications.info('Added to Soldier stock.')
    return item
  } catch (e) {
    report(e)
    return null
  }
}

async function addCatalogue() {
  if (!game.user.isGM) return
  const missing = missingEquipment(game.items.contents)
  if (!missing.length) return ui.notifications.info('All standard equipment is already listed.')
  const groups = Array.from(new Set(missing.map((x) => x.group)))
  const list = groups
    .map((group) => {
      const entries = missing
        .filter((item) => item.group === group)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(
          ({ name, img }) =>
            `<li><img src="${img}" alt="" width="36" height="36">${foundry.utils.escapeHTML(name)}</li>`,
        )
      return `<section><h3>${group}</h3><ul>${entries.join('')}</ul></section>`
    })
    .join('')
  if (
    !(await DialogV2.confirm({
      window: { title: 'Equipment catalogue' },
      position: { width: Math.min(690, window.innerWidth - 32) },
      content:
        '<p>Players can see these items. Existing names and profiles are skipped.</p>' +
        `<div class="bc-catalogue-preview" tabindex="0">${list}</div>`,
      yes: {
        label: missing.length === 1 ? 'Create 1 item' : 'Create ' + missing.length + ' items',
      },
      no: { label: 'Cancel' },
      rejectClose: false,
    }))
  )
    return
  const folders = {}
  for (const name of groups) {
    const folder =
      game.folders.find((f) => f.type === 'Item' && !f.folder && f.name === name) ??
      (await Folder.create({ type: 'Item', name, sorting: 'a' }))
    folders[name] = folder.id
  }
  const rows = missingEquipment(game.items.contents)
    .filter((i) => missing.includes(i))
    .map(({ group, ...data }) => ({
      ...data,
      system: { ...data.system },
      folder: folders[group],
      ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
    }))
  if (rows.length) await Item.createDocuments(rows, { renderSheet: false })
}
export function registerItems() {
  CONFIG.Item.dataModels.equipment = EquipmentData
  foundry.applications.apps.DocumentSheetConfig.registerSheet(
    Item,
    'black-company',
    EquipmentSheet,
    {
      types: ['equipment'],
      makeDefault: true,
      label: 'Company equipment',
    },
  )
  foundry.helpers.Hooks.on('renderItemDirectory', (_app, html) => {
    const header = html.querySelector('.directory-header')
    if (!game.user.isGM || !header || header.querySelector('.bc-catalogue')) return
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'bc-catalogue'
    button.textContent = 'Equipment catalogue'
    button.onclick = async () => {
      button.disabled = true
      try {
        await addCatalogue()
      } catch (e) {
        report(e)
      } finally {
        button.disabled = false
      }
    }
    header.append(button)
  })
}
