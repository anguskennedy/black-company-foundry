import type { Fight } from './skirmish'

export type Numbers = { allies: number; foes: number }
export type Ranks = Numbers & { wounded: Numbers; last: string; resolved: number }
export function ranks({ allies, foes }: Numbers): Ranks {
  if (![allies, foes].every((n) => Number.isInteger(n) && n >= 0 && n <= 99999))
    throw Error('Enter whole numbers of additional NPCs from 0 to 99,999.')
  return { allies, foes, wounded: { allies: 0, foes: 0 }, last: '', resolved: 0 }
}
// Count rolls, including follow-ups. Major battles track one contribution per soldier separately.
export function countAttack(f: Fight, hit: boolean) {
  const t = (f.attacks ??= { hit: 0, miss: 0 })
  t[hit ? 'hit' : 'miss']++
}
export function otherLosses(f: Fight) {
  const { hit, miss } = f.attacks ?? { hit: 0, miss: 0 }
  const who = hit >= miss ? 'foes' : 'allies'
  const n = f.ranks && hit + miss ? Math.floor((f.ranks[who] - f.ranks.wounded[who]) / 10) : 0
  return {
    hit,
    miss,
    who: who as keyof Numbers,
    n,
    line:
      'Round ' +
      f.round +
      ' · ' +
      hit +
      ' hits / ' +
      miss +
      ' misses · ' +
      (n
        ? n + ' ' + (who === 'foes' ? 'enemy' : 'allied') + ' NPCs wounded'
        : 'No additional wounds'),
  }
}
export function settleRanks(f: Fight) {
  const group = f.ranks
  if (!group || group.resolved === f.round) return ''
  const { who, n, line } = otherLosses(f)
  group.wounded[who] += n
  group.resolved = f.round
  group.last = line
  return line
}
