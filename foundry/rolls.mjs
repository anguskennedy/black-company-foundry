import { extraEffects } from './sorcery'
import { canRetry, diceCount } from './play'
export const values = (roll) => roll?.dice[0].results.map((d) => d.result) ?? []
export async function testRoll(s, test, mode, visibility, extraRisk = false) {
  if (!test) return { dice: [] }
  const roll = () =>
    new foundry.dice.Roll(diceCount(mode) + 'd100').evaluate({
      allowInteractive: visibility !== 'blind',
    })
  const initial = await roll()
  const dice = values(initial)
  if (['public', 'ic'].includes(visibility) && canRetry(s, test, mode, dice, extraRisk)) {
    const retry = await foundry.applications.api.DialogV2.confirm({
      window: { title: 'Stubborn · failed skill test' },
      content:
        '<p>Rolled ' +
        dice.join(' and ') +
        ' against ' +
        test.rating +
        '%. Take 1 additional stress to reroll? Keep the new result. Any original stress cost still applies.</p>',
      yes: { label: 'Reroll' },
      no: { label: 'Keep failure' },
    })
    if (retry) {
      const next = await roll()
      return { roll: [initial, next], first: dice, dice: values(next) }
    }
  }
  return { roll: initial, dice }
}
export function postRoll(roll, data, messageMode) {
  if (Array.isArray(roll))
    return foundry.documents.ChatMessage.create({ ...data, rolls: roll }, { messageMode })
  return roll
    ? roll.toMessage(data, { messageMode })
    : foundry.documents.ChatMessage.create(data, { messageMode })
}

// Ask after control and any preparation refund, just before the Luck roll.
export async function chooseErrancy(name, edges) {
  const escape = foundry.utils.escapeHTML
  return !!(await foundry.applications.api.DialogV2.confirm({
    window: { title: 'Blast errancy · Luck 50%' },
    content:
      '<p>' +
      escape(name) +
      ' · ' +
      escape(edges.join(' + ')) +
      '</p>' +
      '<p>Risk 1 stress to roll twice and keep the better result?</p>' +
      (edges.includes('Company victory')
        ? '<p>This test uses the Company Edge either way.</p>'
        : ''),
    yes: { label: 'Risk 1 stress' },
    no: { label: 'Roll once' },
    rejectClose: false,
  }))
}

// This prompt follows the kept control die, including a Stubborn retry.
// Never turn closing a dialog into another spellcasting roll.
export async function chooseExtra(s, req, die) {
  const list = extraEffects(s, req)
  const manual = list.find((x) => Object.keys(x.bonus).length === 1 && x.bonus.other)
  if (!list.length) throw Error('No available augmentations. Review the spell with the GM.')
  const options = list
    .map((x, i) => '<option value="' + i + '">' + foundry.utils.escapeHTML(x.label) + '</option>')
    .join('')
  const picked = await foundry.applications.api.DialogV2.prompt({
    window: { title: 'Unstable field · kept ' + die },
    content:
      '<p>Spend two extra augmentations. The original costs and control roll stand.</p>' +
      '<label>Extra effects<select name="extra" required><option value="">Choose effects…</option>' +
      options +
      '</select></label>' +
      '<p>Closing leaves the bonus for the GM to adjudicate.</p>',
    ok: {
      label: 'Apply to this spell',
      callback: (_e, button) => button.form.elements.extra.value,
    },
    rejectClose: false,
  })
  if (typeof picked === 'string' && picked && list[+picked]) return list[+picked].bonus
  if (manual) return manual.bonus
  throw Error('No room for a manual bonus. Review the roll with the GM.')
}

// Review the dice already posted by the player. The current rules supply the mode.
export function reviewedDice(message, mode) {
  const rolls = message.rolls
  const n = diceCount(mode)
  if (
    ![1, 2].includes(rolls.length) ||
    rolls.some((r) => r.formula !== n + 'd100' || values(r).length !== n)
  )
    throw Error('Roll no longer matches the test.')
  return { dice: values(rolls.at(-1)), first: rolls.length === 2 ? values(rolls[0]) : undefined }
}
