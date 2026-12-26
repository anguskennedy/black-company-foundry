import { spells } from '../src/rules/spells'
import { capacities, describeSpell, type Choices } from './sorcery'

// p. 48. Directing fire is another action within the existing concentration.
// Keep the paid capacities and casting identity, never the original roll or costs.
export type FireFocus = Pick<Choices, 'spend' | 'exemptions'> & {
  power: number
  casting: string
  tagRef?: string
}
export const fireActions = ['Shape flames and smoke', 'Ignite', 'Extinguish', 'Reduce by one step']
export const fires = ['Minor', 'Major', 'All-consuming']
export function fireIntent(c: Choices) {
  const intent = c.note || fireActions[0]
  const level = c.fireLevel ?? (intent === fireActions[3] ? 1 : (c.spend.fire ?? 0))
  if (
    !fireActions.includes(intent) ||
    !Number.isInteger(level) ||
    level < 0 ||
    level > 2 ||
    (intent === fireActions[3] ? level === 0 : level > (c.spend.fire ?? 0))
  )
    throw Error('Choose a fire action and severity within the spell’s capacity.')
  const detail =
    intent === fireActions[3]
      ? fires[level] + ' → ' + fires[level - 1]
      : intent === fireActions[0]
        ? intent
        : intent + ' · ' + fires[level]
  return [detail, c.fireSource?.trim().slice(0, 120)].filter(Boolean).join(' · ')
}
export function sustainedFire(raw: string) {
  if (!raw) throw Error('Older casting. Check the fire capacities with the GM.')
  const focus = JSON.parse(raw) as FireFocus
  const sp = spells.find((s) => s.id === 'fire-talent')!
  const base = sp.name,
    fields = capacities(sp, base, false)
  const effects: Record<string, string> = {}
  for (const [k, index] of Object.entries(focus.spend)) {
    const option = fields[k]?.options[index]
    if (!Number.isInteger(index) || !option)
      throw Error('Check the original Fire Talent capacities.')
    if (index) effects[k] = option.value
  }
  const profile = describeSpell(sp, fields, effects)
  if (profile.duration !== 'Concentration' || !focus.casting || !Number.isSafeInteger(focus.power))
    throw Error('Check the original Fire Talent casting.')
  return { ...profile, sp, base, fields, effects, used: focus.power, casting: '1 action', focus }
}
