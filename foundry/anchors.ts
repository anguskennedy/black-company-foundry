import { seconds, tick, heldFast, type Anchor } from './arcana'
import { able, type Live } from './play'
import { gifted, spellsOf } from './service'
import { unit, type Fight, type Roster } from './skirmish'
import { plan, incompatibleEffects, type Patch } from './sorcery'

// p. 57 gives six periods. Further periods need an explicit ruling.
const periods = ['10 days', '1 month', '3 months', '1 year', '3 years', '10 years']
export function anchorWork(x: Anchor) {
  const period = periods[x.later]
  const required = x.work?.required ?? (period ? seconds(period) / 86400 : 0)
  const done =
    x.work?.sessions.reduce((n, row) => n + Math.round(row.days * (row.helpers.length + 1)), 0) ?? 0
  return {
    period,
    required,
    done: Math.min(required, done),
    ready: required > 0 && done >= required,
  }
}
// Work can add one effect point to the existing spell. It cannot replace
// the formula, blend the completed cast, or reset the anchor's lifetime.
export function increases(s: Live, x: Anchor) {
  const formula = plan(s, x.id, x.choices)
  return Object.entries(formula.fields).flatMap(([key, f]) => {
    const current = x.choices.spend[key] ?? 0
    if (['anchor', 'blend', 'exempt'].includes(key)) return []
    return f.options.flatMap((o, i) => {
      if (i <= current || o.cost - f.options[current].cost !== 1) return []
      const spend = { ...x.choices.spend, [key]: i }
      return incompatibleEffects({ ...x.choices, spend })
        ? []
        : [{ label: f.label + ' · ' + o.value, field: key + '-' + i, spend }]
    })
  })
}
export function knowsSpell(s: Live | undefined, id: string) {
  return !!s && gifted(s) && !s.severed && spellsOf(s).some((x) => x.id === id)
}
// Sharing Power is work by a living sorcerer. The anchor itself can outlive its maker.
export function canContribute(s: Live | undefined) {
  return !!s && gifted(s) && !s.severed && !s.veiled && able(s) && !heldFast(s)
}
export function anchorHelpers(r: Roster, k: string, id: string) {
  return Object.keys(r.pc).filter((who) => who !== k && knowsSpell(r.pc[who], id))
}
export function elapsedWorkDays(s: Live, x: Anchor) {
  if (x.permanent) return 0
  const label = plan(s, x.id, x.choices).effects.anchor
  if (!label) return 0
  return Math.max(0, seconds(label) - Math.round((x.days + (x.workedDays ?? 0)) * 86400)) / 86400
}
// A divided final session can be shorter than a full day's work. Each
// possible team size divides a day evenly in the existing spell clock.
export function workTime(s: Live, x: Anchor, remaining: number, workers: number, days: number) {
  const finish = remaining / workers
  const available = elapsedWorkDays(s, x)
  const extra = x.permanent ? 0 : Math.max(0, Math.round((days - available) * 86400)) / 86400
  return { finish, available, extra, expires: !x.permanent && extra >= x.days }
}
export function dayLabel(days: number) {
  const n = Math.trunc(days)
  const part = new Map([
    [21600, '¼'],
    [28800, '⅓'],
    [43200, '½'],
    [57600, '⅔'],
    [64800, '¾'],
  ]).get(Math.round((days - n) * 86400))
  const label = part ? (n || '') + part : Number(days.toFixed(5))
  return label + (days === 1 ? ' day' : ' days')
}
export type Work = { days: number; helpers: string[]; required?: number; elapse?: boolean }
export function recordWork(r: Roster, k: string, index: number, w: Work, gm: boolean) {
  const s = r.pc[k],
    x = s.anchors[index]
  const status = anchorWork(x)
  const required = status.required || (gm && w?.required) || 0
  if (
    !Number.isSafeInteger(required) ||
    required < 1 ||
    (w?.required !== undefined && w.required !== required)
  )
    throw Error('The GM must confirm the next work period.')
  if (status.ready) throw Error('Apply the completed increase first.')
  const eligible = anchorHelpers(r, k, x.id)
  if (
    !Array.isArray(w?.helpers) ||
    w.helpers.length > 3 ||
    new Set(w.helpers).size !== w.helpers.length ||
    w.helpers.some((id) => !eligible.includes(id) || !able(r.pc[id]) || heldFast(r.pc[id]))
  )
    throw Error('Choose up to three distinct assistants who know this spell and can work.')
  const { days, helpers } = w
  const { finish, extra, expires } = workTime(
    s,
    x,
    required - status.done,
    helpers.length + 1,
    days,
  )
  if (days !== finish && (!Number.isSafeInteger(days) || days < 1 || days > finish))
    throw Error('Enter completed working days for this increase only.')
  // Use the normal spell clock. Care or Elapsed may already have aged a temporary anchor.
  if (extra && !w.elapse)
    throw Error('Record the elapsed time first or confirm advancing the spell clock.')
  if (expires) throw Error('The anchor expires before this work is complete.')
  const anchors = structuredClone(s.anchors)
  const a = anchors[index]
  a.workedDays = (a.workedDays ?? 0) + days
  const work = (a.work ??= { required, sessions: [] })
  work.sessions.push({ days, helpers: helpers.map((id) => r.names[id]) })
  const patch: Patch = { anchors }
  if (extra) Object.assign(patch, tick({ ...s, anchors }, Math.round(extra * 86400)))
  return { patch, extra, status: anchorWork(a) }
}

// A temporary anchor can expire between two checks. Only permanent anchors
// occupy slots in the round record. Their order is fixed during an encounter.
export function anchorReview(f: Fight, s: Live, k: string, index: number) {
  const slot = s.anchors.slice(0, index).filter((x) => x.permanent).length
  return { slot, reviewed: unit(f, k).anchorReviews?.find((x) => x.slot === slot) }
}
export function markAnchor(f: Fight, s: Live, k: string, index: number, activated: boolean) {
  if (!s.anchors[index]?.permanent || s.anchors[index].activation !== 'condition')
    throw Error('Choose a permanent anchor.')
  const { slot, reviewed } = anchorReview(f, s, k, index)
  if (reviewed) throw Error('This anchor was already reviewed this round.')
  const u = unit(f, k)
  ;(u.anchorReviews ??= []).push({ slot, activated })
}
export function pendingAnchors(f: Fight, r: Roster) {
  return Object.keys(r.pc).flatMap((k) =>
    r.pc[k].anchors.flatMap((x, index) =>
      x.permanent && x.activation !== 'item' && !anchorReview(f, r.pc[k], k, index).reviewed
        ? [{ k, index, x }]
        : [],
    ),
  )
}

export function requireBoardAttack(f: Fight, r: Roster) {
  requireOpening(f, r)
  throw Error('Use the weapon pop-up or encounter board for a targeted attack during combat.')
}
export function requireOpening(f: Fight, r: Roster) {
  if (pendingAnchors(f, r).length)
    throw Error('Review permanent anchors before anyone acts this round.')
}
