import { rituals, spells } from '../src/rules/spells'
import { seconds, type Effect } from './arcana'
import { capacities, describeSpell, type Choices } from './sorcery'

// pp. 39–40, 55. Use the same scale as a new spell. A fixed spell cannot
// retroactively change casting actions, trigger a Flash or create a new anchor.
export function alterationFields(e: Effect) {
  const sp = spells.find((s) => s.id === e.id)
  if (!sp || !e.seconds || !e.spend || e.spend.flash) return
  const base = sp.name.split(' (')[0]
  const fields = capacities(sp, base, rituals.includes(base))
  const ongoing = [
    'keen',
    'protect',
    'duration',
    'mute',
    'area',
    'range',
    'senses',
    'detail',
    'animation',
  ]
  return { sp, fields, keys: ongoing.filter((key) => fields[key]) }
}

export function alterSpell(e: Effect, c: Choices, budget: number) {
  if (c.alteration === 'dispel') {
    if (e.power >= budget)
      throw Error('Remove all remaining augmentations first. Dispel needs one more option.')
    return { effect: null, summary: 'Dispel · ' + (e.power + 1) + ' options' }
  }
  const data = alterationFields(e)
  if (!data) throw Error('Incomplete capacity record. Check this spell with the GM.')
  const { sp, fields, keys } = data
  const spend = { ...e.spend }
  let added = 0,
    removed = 0,
    amount = e.amount
  const labels: string[] = []
  for (const [key, index] of Object.entries(c.revisions ?? {})) {
    if (!keys.includes(key) || !Number.isInteger(index))
      throw Error('Choose a valid ongoing capacity.')
    const scale = fields[key],
      prior = spend[key] ?? 0
    const from = scale.options[prior],
      to = scale.options[index]
    if (!from || !to) throw Error('Choose a valid capacity step.')
    if (prior === index) continue
    const delta = to.cost - from.cost
    added += Math.max(0, delta)
    removed += Math.max(0, -delta)
    if (key === 'keen' || key === 'protect') amount += index - prior
    spend[key] = index
    labels.push(scale.label + ' ' + from.value + ' → ' + to.value)
  }
  // An exchange uses one option for each paired point, even across capacities.
  const cost = Math.max(added, removed)
  if (!cost) throw Error('Choose a capacity to change or dispel the spell.')
  if (cost > budget)
    throw Error('This change costs ' + cost + ' options. Available · ' + budget + '.')
  if (removed > e.power) throw Error('Check the remaining augmentations with the GM.')
  const values: Record<string, string> = {}
  for (const [key, index] of Object.entries(spend)) {
    if (index && fields[key]?.options[index]) values[key] = fields[key].options[index].value
  }
  const { details, duration } = describeSpell(sp, fields, values)
  const next = sp.id === 'healing' ? e.duration : duration
  if (!seconds(next)) throw Error('Choose a fixed duration.')
  const left = e.seconds + seconds(next) - seconds(e.duration)
  const expired = left <= 0 || (e.id === 'protection' && amount <= 0)
  const effect = expired
    ? null
    : {
        ...e,
        spend,
        amount,
        power: e.power + added - removed,
        muted: !!spend.mute,
        duration: next,
        seconds: left,
        details,
      }
  const summary =
    labels.join(' · ') + ' · ' + cost + ' / ' + budget + ' options' + (expired ? ' · ended' : '')
  return { effect, summary }
}
