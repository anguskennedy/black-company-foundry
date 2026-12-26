import { cap, type Skill } from '../src/rules/tables'
import type { Party } from './campaign'
import { approachFor, record, type RecordBook } from './field'
import { inventory, quantity, funds, weight, type Stack } from './service'
import { absorb, keenness } from './arcana'
import {
  sheetPlan,
  testBlock,
  resolveTest,
  rollOptions,
  modes,
  able,
  type Live,
  type Mode,
} from './play'
import type { Patch } from './sorcery'
import { trait } from './traits'

export type Find = { source: string; days: number; meals: string[][] }
export type Debt = { reason: string; cp: number; item?: Stack }
export type ItemAction = 'use' | 'issue' | 'buy' | 'lost' | 'broken' | 'sale' | 'handoff'
export type TestAction = 'haggle' | 'gamble' | 'savings'
export type Move = {
  pc: string
  action: ItemAction | TestAction | 'pay' | 'settle' | 'feed' | 'tonk'
  item?: string
  qty?: number
  enchanted?: boolean
  amount?: number
  currency?: number
  recruit?: boolean
  target?: string
  day?: number
  index?: number
  group?: string[]
  winners?: string[]
  tonk?: boolean
  dropped?: string
  skill?: Skill
  mode?: Mode
  period?: number
}
export const samples: Record<string, number> = {
  shovel: 10,
  pick: 10,
  'first-aid-pouch': 10,
  dagger: 10,
  spear: 10,
  mace: 10,
  battleaxe: 10,
  greataxe: 10,
  'hunting-bow': 10,
  sling: 10,
  shield: 10,
  'surgeons-tools': 100,
  sword: 100,
  halberd: 100,
  crossbow: 100,
  'war-bow': 100,
  chainmail: 1000,
  brigandine: 1000,
  greatsword: 1000,
  arbalest: 1000,
}
export const moneyTests = ['haggle', 'gamble', 'savings']
export const units = ['cp', 'sp', 'gp']
export const total = (wallet: number[]) => wallet[0] + 100 * wallet[1] + 10000 * wallet[2]
export const coins = (wallet: number[]) => wallet.map((n, i) => n + ' ' + units[i]).join(' · ')
function whole(n: number | undefined, min = 1) {
  if (n === undefined || !Number.isSafeInteger(n) || n < min)
    throw Error('Enter a whole amount of at least ' + min + '.')
  return n!
}
function amount(m: Move) {
  const currency = whole(m.currency ?? 0, 0)
  if (currency > 2) throw Error('Check the denomination.')
  return whole(whole(m.amount) * 100 ** currency)
}
// Preserve the actual coin counts. Make change only when payment requires it.
export function exchange(s: Live, cp: number, unit = 0) {
  const wallet = [...funds(s)]
  if (!Number.isSafeInteger(cp) || !Number.isInteger(unit) || unit < 0 || unit > 2)
    throw Error('Check the settlement.')
  if (cp < 0) {
    let left = -cp
    if (total(wallet) < left) throw Error('Not enough coins. Settle the shortfall at the table.')
    for (let i = 2; i >= 0; i--) {
      const n = Math.min(wallet[i], Math.floor(left / 100 ** i))
      wallet[i] -= n
      left -= n * 100 ** i
    }
    if (left) {
      const i = wallet.findIndex((n, i) => n > 0 && 100 ** i > left)
      wallet[i]--
      cp = 100 ** i - left
      unit = i - 1
    } else cp = 0
  }
  for (let i = unit; i >= 0; i--) {
    const n = Math.floor(cp / 100 ** i)
    wallet[i] += n
    cp -= n * 100 ** i
  }
  if (wallet.some((x) => !Number.isSafeInteger(x) || x < 0 || x > 9999999))
    throw Error('Check the coin amounts.')
  return wallet
}
function soldier(party: Party, id: string) {
  if (!Object.hasOwn(party, id)) throw Error('Choose an enlisted soldier.')
  return party[id].s
}
function item(s: Live, m: Move, add = false) {
  const i = inventory(s).find((i) => i.id === m.item)
  const qty = whole(m.qty)
  if (!i || (!add && qty > i.quantity)) throw Error('Check the item and available quantity.')
  if (!add) {
    const spell = keenness(s, i.id)
    const enchanted = spell && !spell.thrown
    if (m.enchanted && !enchanted) throw Error('Check the current Keenness spell.')
    if (enchanted) {
      if (qty < i.quantity && typeof m.enchanted !== 'boolean')
        throw Error('Choose whether the quantity includes the enchanted item.')
      if (qty === i.quantity && m.enchanted === false)
        throw Error('One item has Keenness. Reduce the ordinary quantity.')
      if (m.enchanted !== false && m.action !== 'handoff')
        throw Error(
          'Transfer the enchanted item in Stores or end Keenness. It crumbles when the spell ends.',
        )
    }
  }
  return { ...i, quantity: qty }
}
function give(s: Live, i: Stack) {
  const list = inventory(s)
  const old = list.find((x) => x.id === i.id && x.name === i.name)
  if (old) {
    const n = old.quantity + i.quantity
    if (n > 99999) throw Error('Check the quantity.')
    return {
      stock: list.map((x) =>
        x === old
          ? { ...old, quantity: n, lb: (old.lb * old.quantity + i.lb * i.quantity) / n }
          : x,
      ),
    }
  }
  let id = i.id
  if (id.startsWith('loot-')) {
    let n = list.length
    while (list.some((x) => x.id === 'loot-' + n)) n++
    id = 'loot-' + n
  } else if (list.some((x) => x.id === id)) throw Error('Check the destination stack.')
  return { stock: [...list, { ...i, id }] }
}
export function moneyPlan(book: RecordBook, party: Party, m: Move) {
  const hero = soldier(party, m.pc)
  const s = { ...hero, approach: approachFor(book) }
  if (!able(s)) throw Error('Choose a soldier able to make a test.')
  let skill: Skill = 'command',
    name = 'Six months of savings'
  const haggler = !!trait(s, 'Haggler')
  if (m.action === 'gamble') {
    if (amount(m) > total(funds(s))) throw Error('Check the stake against the purse.')
    const g = s.skills.guile.rating,
      i = s.skills.insight.rating
    skill = (g === i && m.skill === 'insight') || i < g ? 'insight' : 'guile'
    name = 'Gambling'
  } else if (m.action === 'haggle') {
    if (!haggler || !['guile', 'insight'].includes(m.skill ?? ''))
      throw Error('Haggler requires Guile or Insight.')
    skill = m.skill!
    name = 'Selling loot · ' + item(s, m).name
    amount(m)
  } else if (m.action === 'savings') {
    if (m.period !== s.savingsPeriods + 1) throw Error('Check which six months are being resolved.')
  } else throw Error('Choose a money test.')
  const context = haggler && skill !== 'command' ? ['Haggler'] : []
  const p = sheetPlan(
    s,
    { id: m.action, skill, name, rating: s.skills[skill].rating, detail: '' },
    { context },
  )
  const options = rollOptions(s, p.net, p.fixed)
  const mode = m.mode ?? p.mode
  const issue = testBlock(s, p.test, mode, p.net)
  if (issue) throw Error(issue)
  return { ...p, mode, options, s }
}
export type Result = {
  book: RecordBook
  patches: Record<string, Patch>
  line: string
  lines: string[]
  keys: string[]
}
export function moneyRoll(
  book: RecordBook,
  party: Party,
  m: Move,
  dice: number[],
  first?: number[],
) {
  const p = moneyPlan(book, party, m)
  const roll = resolveTest(p.s, p.test, p.mode, dice, p.net, first)
  const faces = m.action === 'savings' ? (roll.critical ? 10 : roll.ok ? 100 : 0) : 0
  const lines = [
    cap(p.test.skill) +
      ' ' +
      p.test.rating +
      '% · ' +
      modes[p.mode] +
      ' · ' +
      dice.join(' / ') +
      ' · ' +
      roll.outcome,
    ...p.plus.map((x) => 'Edge · ' + x),
    ...p.minus.map((x) => 'Snag · ' + x),
    ...roll.hints,
  ]
  return { roll, lines, faces }
}
export type MoneyRoll = ReturnType<typeof moneyRoll> & { extra?: number }
// The book gives ratios, without a rule for fractions of a copper.
export function settlement(m: Move, outcome?: MoneyRoll) {
  let cp = 0
  if (m.action === 'pay' && m.recruit) cp = amount(m) / 2
  if (m.action === 'sale' || m.action === 'haggle')
    cp = (amount(m) * whole(m.qty) * (outcome?.roll.ok ? 3 : 2)) / 20
  if (m.action === 'gamble' && outcome?.roll.ok && !outcome.roll.critical) cp = amount(m) / 2
  return Number.isInteger(cp) ? undefined : cp
}
export function transaction(
  b: RecordBook,
  party: Party,
  m: Move,
  outcome?: MoneyRoll,
  agreed?: number,
): Result {
  const s = soldier(party, m.pc)
  const patches: Record<string, Patch> = {}
  const p: Patch = {}
  const lines = [...(outcome?.lines ?? [])]
  const name = (k: string) => party[k].name
  let changes: Partial<RecordBook> = {}
  let summary = ''
  const payout = (n: number, unit = 0) => {
    if (!Number.isInteger(n)) {
      if (agreed === undefined)
        throw Error('The result is ' + n + ' cp. Confirm actual coin payment at the table.')
      lines.push('Calculated ' + n + ' cp · table settlement ' + whole(agreed, 0) + ' cp')
      n = agreed
    }
    p.wallet = exchange(s, n, unit)
    return n
  }
  const addDebt = (d: Debt) => {
    p.debts = [...s.debts, d]
  }
  if (moneyTests.includes(m.action)) {
    if (!outcome) throw Error('Roll the required test first.')
    moneyPlan(b, party, m)
    Object.assign(p, outcome.roll.changes)
    absorb(s, p)
    if (b.carry) changes = { carry: 0, carryRevision: b.revision + 1 }
  } else if (outcome) throw Error('No test is required.')
  switch (m.action) {
    case 'pay': {
      if (typeof m.recruit !== 'boolean') throw Error('Confirm first-year status.')
      const full = amount(m)
      const paid = payout(m.recruit ? full / 2 : full, m.currency)
      summary =
        (m.recruit ? 'First year · half of ' + full + ' cp' : 'Pay') + ' · received ' + paid + ' cp'
      break
    }
    case 'sale':
    case 'haggle': {
      const i = item(s, m)
      const value = whole(amount(m) * i.quantity)
      const boost = outcome?.roll.ok
      const paid = payout((value * (boost ? 3 : 2)) / 20, m.currency)
      Object.assign(
        p,
        quantity(s, i.id, inventory(s).find((x) => x.id === i.id)!.quantity - i.quantity),
      )
      summary =
        'Sold ' +
        i.quantity +
        ' × ' +
        i.name +
        ' · ' +
        (boost ? '15%' : '10%') +
        ' of ' +
        value +
        ' cp · received ' +
        paid +
        ' cp'
      break
    }
    case 'issue':
    case 'use':
    case 'buy':
    case 'handoff':
    case 'lost':
    case 'broken': {
      const add = m.action === 'issue' || m.action === 'buy'
      const i = item(s, m, add)
      const n = inventory(s).find((x) => x.id === i.id)!.quantity
      Object.assign(p, quantity(s, i.id, n + (add ? 1 : -1) * i.quantity))
      summary =
        {
          issue: 'Issued',
          use: 'Used',
          buy: 'Purchased',
          handoff: 'Transferred',
          lost: 'Lost',
          broken: 'Broken',
        }[m.action] +
        ' ' +
        i.quantity +
        ' × ' +
        i.name
      if (m.action === 'handoff') {
        if (!m.target || m.target === m.pc) throw Error('Select another soldier.')
        const recipient = soldier(party, m.target)
        const received: Patch = give(recipient, i)
        const spell = keenness(s, i.id)
        if (spell && !spell.thrown && m.enchanted !== false) {
          if (s.effects.some((e) => e.id === 'force' && e.item === i.id))
            throw Error(
              'End Force before transferring ammunition affected by both Force and Keenness.',
            )
          if (keenness(recipient, i.id))
            throw Error('The recipient already has Keenness on this weapon stack.')
          if (recipient.field === 'dead')
            throw Error('End Keenness before moving an enchanted item into a dead field.')
          if (party[m.pc].combat !== party[m.target].combat)
            throw Error('Keep the enchanted item in the same encounter until Keenness ends.')
          // Keep the original casting and caster. This is a move, not expiry.
          p.effects = s.effects.filter((e) => e !== spell)
          received.effects = [...recipient.effects, spell]
          lines.push('Keenness moves with one ' + i.name + '.')
        }
        patches[m.target] = received
        summary += ' to ' + name(m.target)
      } else if (m.action === 'buy') {
        const cost = whole(amount(m) * i.quantity)
        p.wallet = exchange(s, -cost)
        summary += ' · paid ' + cost + ' cp'
      } else if (m.action === 'lost' || m.action === 'broken') {
        if (m.action === 'broken' && m.amount === 0) summary += ' · no charge by agreement'
        else {
          const cost = whole(amount(m) * i.quantity)
          addDebt({ reason: 'Replace ' + i.quantity + ' × ' + i.name, cp: cost, item: i })
          summary += ' · owes ' + cost + ' cp'
        }
      }
      break
    }
    case 'settle': {
      const debt = s.debts[whole(m.index, 0)]
      if (!debt) throw Error('Choose an outstanding cost.')
      p.wallet = exchange(s, -debt.cp)
      p.debts = s.debts.filter((_x, i) => i !== m.index)
      if (debt.item) Object.assign(p, give(s, debt.item))
      summary = debt.reason + ' · paid ' + debt.cp + ' cp'
      break
    }
    case 'feed': {
      const find = b.finds?.[whole(m.index, 0)]
      const ids = m.group ?? []
      if (!find) throw Error('Choose an available find.')
      const day = whole(m.day ?? find.meals.length, 0)
      const previous = find.meals[day] ?? []
      const all = [...previous, ...ids]
      if (
        day >= find.days ||
        day > find.meals.length ||
        !ids.length ||
        all.length > 4 ||
        new Set(all).size !== all.length
      )
        throw Error('Choose up to four different soldiers for that day.')
      ids.forEach((k) => soldier(party, k))
      const meals = [...find.meals]
      meals[day] = all
      changes.finds = b.finds!.map((x) => (x === find ? { ...find, meals } : x))
      summary =
        'Food and water · day ' + (day + 1) + ' of ' + find.days + ' · ' + ids.map(name).join(', ')
      break
    }
    case 'gamble': {
      const n = amount(m)
      const { ok, critical } = outcome!.roll
      const delta = ok ? (critical ? n : n / 2) : critical ? -2 * n : -n
      const paid = payout(Math.max(delta, -total(funds(s))), m.currency)
      summary =
        'Gambling · stake ' +
        n +
        ' cp · ' +
        (delta < 0 ? 'lost ' : 'won ') +
        Math.abs(delta) +
        ' cp'
      if (delta < paid) summary += ' · ' + (paid - delta) + ' cp still to settle at the table'
      break
    }
    case 'savings': {
      const { faces, extra, roll } = outcome!
      if (faces ? !extra || whole(extra) > faces : extra !== undefined)
        throw Error('Check the savings dice.')
      p.savingsPeriods = m.period
      const n = (extra ?? 0) * (roll.critical ? 100 : 1)
      if (roll.ok) p.wallet = exchange(s, n, roll.critical ? 1 : 0)
      if (roll.critical && !roll.ok) {
        addDebt({ cp: n, reason: 'Savings debt · period ' + m.period })
        lines.push('Agree who can enforce this debt.')
      }
      if (faces) lines.push('1d' + faces + ' · ' + extra + (roll.critical ? ' sp' : ' cp'))
      summary =
        'Six months · period ' +
        m.period +
        ' · ' +
        (roll.ok ? 'saved ' + n + ' cp' : n ? 'owes ' + n + ' cp' : 'no savings')
      break
    }
    case 'tonk': {
      const winners = m.winners ?? [],
        losers = m.group ?? []
      const all = [...winners, ...losers]
      if (
        !winners.length ||
        !losers.length ||
        !all.includes(m.pc) ||
        new Set(all).size !== all.length ||
        (m.tonk && (winners.length !== 1 || m.dropped)) ||
        (m.dropped && !losers.includes(m.dropped))
      )
        throw Error('Choose winners and losers for the played hand.')
      const stake = amount(m)
      let winnings = 0
      for (const k of losers) {
        const pay = stake * (m.tonk || m.dropped === k ? 2 : 1)
        patches[k] = { wallet: exchange(soldier(party, k), -pay * winners.length) }
        winnings += pay
      }
      for (const k of winners)
        patches[k] = { wallet: exchange(soldier(party, k), winnings, m.currency) }
      if (m.tonk) lines.push('All royal cards · double from each loser')
      if (m.dropped) lines.push(name(m.dropped) + ' lost the drop · double to each winner')
      summary =
        'Tonk · ' +
        winners.map(name).join(', ') +
        ' won ' +
        winnings +
        ' cp each from ' +
        losers.map(name).join(', ')
      break
    }
    default:
      throw Error('Choose a stores or money action.')
  }
  if (Object.keys(p).length) patches[m.pc] = p
  for (const [k, patch] of Object.entries(patches)) {
    const hero = party[k].s
    const next = { ...hero, ...patch }
    if (patch.wallet) lines.push(name(k) + ' · ' + coins(funds(hero)) + ' → ' + coins(patch.wallet))
    if (patch.wallet || patch.stock)
      lines.push(name(k) + ' · ' + weight(hero) + ' → ' + weight(next) + ' lb')
  }
  const line = (m.action === 'tonk' || m.action === 'feed' ? '' : name(m.pc) + ' · ') + summary
  const keys = [
    ...new Set([m.pc, ...Object.keys(patches), ...(m.action === 'feed' ? (m.group ?? []) : [])]),
  ]
  changes.lastDeal = b.revision + 1
  return { book: record(b, line, changes), patches, line, lines, keys }
}
