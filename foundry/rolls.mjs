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
