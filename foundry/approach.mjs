// One world-wide modifier, shared by all soldiers. Only a snapshot goes to a roller.
import { record, approachFor } from './field'
const id = 'black-company'
const read = () => JSON.parse(game.settings.get(id, 'squad'))
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
export function snapshot(actor) {
  const s = actor.system.toObject()
  const approach = actor.type !== 'npc' && approachFor(read())
  return approach ? { ...s, approach } : s
}
export function checkApproach(expected, current = approachFor(read())) {
  if ((expected?.carry ?? 0) !== (current?.carry ?? 0) || expected?.revision !== current?.revision)
    throw Error('The previous approach changed. Review the current test.')
}
export function checkRuling(value, gm = game.user?.isGM) {
  if (value !== undefined && !gm) throw Error('Only the GM can override a roll.')
}

// A single GM serializes writes from all sheet, board and squad review windows.
let writing = false
export async function squadWrite(work) {
  if (!game.user.isGM || (game.users?.activeGM && !game.user.isActiveGM))
    throw Error('The active GM must apply this squad change.')
  if (writing) throw Error('Another squad action is being saved. Review the record first.')
  writing = true
  try {
    return await work()
  } finally {
    writing = false
  }
}
async function save(next) {
  await game.settings.set(id, 'squad', JSON.stringify(next))
  if (!same(read(), next)) throw Error('Could not save the squad record.')
}
// Reserve the modifier before writing documents. Revert the reservation if those writes fail.
// A later note can coexist with Undo, a newer field roll cannot.
export async function withApproach(ticket, work, restore) {
  if (!ticket && !restore) return work()
  return squadWrite(async () => {
    const before = read()
    if (restore) {
      if (before.carry || before.carryRevision !== restore.revision)
        throw Error('A later field action superseded this modifier. Keep the current squad record.')
    } else checkApproach(ticket)
    const carry = restore?.carry ?? 0
    const label = (ticket ?? restore).carry > 0 ? 'Edge' : 'Snag'
    const next = record(
      before,
      label + (restore ? ' restored by Undo.' : ' used on a skill test.'),
      {
        carry,
        carryRevision: before.revision + 1,
      },
    )
    try {
      await save(next)
      return await work({ carry: ticket?.carry, revision: next.revision })
    } catch (e) {
      if (same(read(), next)) await save(before)
      throw e
    }
  })
}
