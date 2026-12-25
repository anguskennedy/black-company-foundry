import type { Fight, Roster } from './skirmish'

export const sides = {
  company: 'Company',
  opposition: 'Opposition',
  neutral: 'Neutral',
  reserve: 'Reserve',
}
export type Side = keyof typeof sides
export const criteria = {
  manual: 'GM decides',
  progress: 'Objective successes',
  attacks: 'Successful Company attacks',
  eliminate: 'No active opponents',
  rounds: 'Survive complete rounds',
  rout: 'Attack target or no active opponents',
}
export type Criterion = keyof typeof criteria
export type Objective = {
  name: string
  detail: string
  rule: Criterion
  result: '' | 'Victory' | 'Defeat' | 'Abandoned'
}
export const standard: Objective = {
  name: 'Win the engagement',
  detail: '',
  rule: 'rout',
  result: '',
}
export const brief = (f: Fight) => f.objective ?? standard
export const counted = (rule: Criterion) => !['eliminate', 'manual'].includes(rule)
export const attackGoal = (f: Fight) => ['attacks', 'rout'].includes(brief(f).rule)
export const progress = (f: Fight) => (brief(f).rule === 'rounds' ? f.round - 1 : f.hits)
export function describe(f: Fight) {
  const rule = brief(f).rule
  return criteria[rule] + (counted(rule) ? ' · ' + progress(f) + ' / ' + f.goal : '')
}
export function setObjective(f: Fight, o: Objective, goal: number, reset = false) {
  if (
    !o ||
    !Object.hasOwn(criteria, o.rule) ||
    typeof o.name !== 'string' ||
    !o.name.trim() ||
    o.name.length > 80 ||
    typeof o.detail !== 'string' ||
    o.detail.length > 300 ||
    !Number.isInteger(goal) ||
    goal < 1 ||
    goal > 999
  )
    throw Error('Name the objective and choose a target between 1 and 999.')
  if (reset || o.rule !== brief(f).rule) f.hits = 0
  f.objective = { name: o.name.trim(), detail: o.detail.trim(), rule: o.rule, result: '' }
  f.goal = goal
}
export const side = (f: Fight, r: Roster, id: string): Side =>
  f.units.find((u) => u.id === id)?.side ?? (r.pc[id] ? 'company' : 'opposition')
export const active = (value: Side) => value === 'company' || value === 'opposition'
export const hostile = (f: Fight, r: Roster, a: string, b: string) => {
  const x = side(f, r, a),
    y = side(f, r, b)
  return active(x) && active(y) && x !== y
}
export function outcome(f: Fight, standing: boolean, opposition: boolean) {
  const o = brief(f)
  if (o.result) return o.result
  if ((o.rule === 'eliminate' || o.rule === 'rout') && !opposition) return 'Victory'
  if (counted(o.rule) && progress(f) >= f.goal) return 'Victory'
  if (!standing && o.rule !== 'manual' && o.rule !== 'progress') return 'Defeat'
  return ''
}
