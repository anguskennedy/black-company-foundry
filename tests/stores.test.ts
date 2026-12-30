import { test, expect } from 'vitest'
import { example } from './fixtures'
import { shared } from '../src/files'
import { newSoldier } from '../foundry/play'
import { inventory, count, funds, weight } from '../foundry/service'
import { fieldPlan, initialField, fieldResult, type Party } from '../foundry/campaign'
import { newBook, attempt, initialAttempt } from '../foundry/field'
import {
  allocate,
  decision,
  played,
  awaiting,
  sessionDone,
  type Decision,
  type Selection,
} from '../foundry/session'
import { total, exchange, transaction, moneyRoll, moneyPlan, type Move } from '../foundry/stores'
function setup() {
  const a = newSoldier(shared(example())),
    b = newSoldier(shared(example(true)))
  a.wallet = [100, 0, 0]
  a.worn = false
  a.skills.command.rating = a.skills.insight.rating = a.skills.alertness.rating = 60
  a.skills.guile.rating = 40
  const party: Party = {
    a: { s: a, name: 'Stitch', combat: false, owned: true },
    b: { s: b, name: 'Flint', combat: false, owned: true },
  }
  const book = newBook()
  const deal = (m: Omit<Move, 'pc'>) => transaction(book, party, { pc: 'a', ...m })
  return { party, a, b, book, deal }
}
const users = [
  { id: 'p', name: 'Scout', actor: 'b' },
  { id: 'q', name: 'Medic', actor: 'a' },
]
const awards: Decision = {
  kind: 'awards',
  players: [
    { player: 'p', ids: ['a', 'b'] },
    { player: 'q', ids: ['a'] },
  ],
  votes: [true, false, true],
}
const marks: Selection = {
  kind: 'marks',
  player: 'p',
  number: 1,
  choices: [{ pc: 'a', skill: 'lore' }, null, { pc: 'b', skill: 'power' }],
}
test('p. 6 · handovers allow one choice per player per yes, even with overlapping rosters', () => {
  const { party, a, b, book } = setup()
  expect(played(played([], 'p', 'a', 'b'), 'p', 'b', 'a')).toEqual([
    { player: 'p', ids: ['a', 'b'] },
  ])
  a.skills.craft.advancement = true
  const result = decision(book, party, users, awards)
  Object.assign(a, result.patches.a)
  Object.assign(b, result.patches.b)
  const out = allocate(result.book, party, marks)
  expect(out.patches).toEqual({
    a: { 'skills.lore.advancement': true },
    b: { 'skills.power.advancement': true },
  })
  expect(a.skills.craft.advancement).toBe(true)
  expect(awaiting(out.book, 'a')).toEqual(['Medic'])
  expect(awaiting(out.book, 'b')).toEqual([])
  expect(() => allocate(JSON.parse(JSON.stringify(out.book)), party, marks)).toThrow(/expired/)
  expect(() => decision(out.book, party, users, awards)).toThrow()
  const resolved = allocate(out.book, party, { ...marks, player: 'q', choices: [null, null, null] })
  expect(sessionDone(resolved.book, party)).toBe(false)
  a.squadSession = b.squadSession = 0
  expect(sessionDone(resolved.book, party)).toBe(true)
})
test('p. 6 · reject unchecked votes, marked skills, duplicates, blocked soldiers and unrelated players', () => {
  const { party, a, b, book } = setup()
  const result = decision(book, party, users, awards)
  a.squadSession = b.squadSession = 1
  const apply = (m: Partial<Selection>) => allocate(result.book, party, { ...marks, ...m })
  expect(() => apply({ choices: [null, marks.choices[0], null] })).toThrow()
  expect(() => apply({ choices: [marks.choices[0], null, marks.choices[0]] })).toThrow()
  expect(() => apply({ player: 'q' })).toThrow()
  expect(() => apply({ number: 2 })).toThrow()
  a.conditions.Exhausted = true
  expect(() => apply({})).toThrow()
  a.conditions.Exhausted = false
  a.skills.lore.advancement = true
  expect(() => apply({})).toThrow()
  expect(() =>
    decision(book, party, users, { ...awards, players: [awards.players[0], awards.players[0]] }),
  ).toThrow()
})
test.each([
  [11, 5],
  [27, 2],
  [82, 0],
  [99, 0],
])('p. 12 · forage %i supplies exactly the printed days for four', (n, days) => {
  const { party, a, book } = setup()
  for (const k of ['c', 'd', 'e']) party[k] = { ...party.a, name: k }
  const result = attempt(
    book,
    party,
    { ...initialAttempt, pc: 'a', participants: ['a'], hazard: 'forage', skill: 'alertness' },
    [n],
  )
  expect(result.book.finds?.[0].days ?? 0).toBe(days)
  const move: Move = { action: 'feed', pc: 'a', index: 0, group: ['a', 'b', 'c', 'd'] }
  let current = result.book
  expect(() => transaction(current, party, { ...move, group: ['a', 'b', 'c', 'd', 'e'] })).toThrow()
  expect(() => transaction(current, party, { ...move, group: ['a', 'a'] })).toThrow()
  for (let i = 0; i < days; i++) current = transaction(current, party, move).book
  expect(() => transaction(current, party, move)).toThrow()
  expect(count(a, 'days-rations')).toBe(3)
})
test('p. 11 · medical supply circumstances are explicit, with no automatic kit charge', () => {
  const { party, a, b } = setup()
  b.damage = 2
  const care = {
    ...initialField,
    kind: 'aid' as const,
    target: 'b',
    context: ['Low supplies or bad conditions'],
  }
  expect(fieldPlan(party, 'a', care).net).toBe(-1)
  care.context.push('Expert treatment and nursing')
  expect(fieldPlan(party, 'a', care).net).toBe(0)
  expect(fieldResult(party, 'a', care, [20]).changes.a?.stock).toBeUndefined()
  expect(count(a, 'first-aid-pouch')).toBe(1)
})
test('p. 28 · transfers conserve carried supplies and weight. Use and issue validate quantities', () => {
  const { a, b, deal } = setup()
  const ration = { item: 'days-rations', qty: 2 }
  const result = deal({ action: 'handoff', target: 'b', ...ration })
  const before = weight(a) + weight(b)
  Object.assign(a, result.patches.a)
  Object.assign(b, result.patches.b)
  expect(count(a, ration.item)).toBe(1)
  expect(count(b, ration.item)).toBe(5)
  expect(weight(a) + weight(b)).toBeCloseTo(before)
  expect(() => deal({ action: 'use', ...ration })).toThrow()
  expect(() => deal({ action: 'handoff', target: 'a', ...ration, qty: 1 })).toThrow()
  expect(count({ ...a, ...deal({ action: 'issue', ...ration }).patches.a }, ration.item)).toBe(3)
})
test('p. 28 · replace missing kit once and distinguish a waived breakage charge', () => {
  const { a, deal } = setup()
  const lost = { item: 'sword', qty: 1, amount: 1, currency: 1 }
  expect(deal({ ...lost, action: 'broken', amount: 0 }).patches.a.debts).toBeUndefined()
  Object.assign(a, deal({ ...lost, action: 'lost' }).patches.a)
  expect(count(a, 'sword')).toBe(0)
  expect(a.debts[0].cp).toBe(100)
  expect(total(funds(a))).toBe(100)
  Object.assign(a, deal({ action: 'settle', index: 0 }).patches.a)
  expect(total(funds(a))).toBe(0)
  expect(count(a, 'sword')).toBe(1)
  expect(() => deal({ action: 'settle', index: 0 })).toThrow()
})
test('pp. 28–29 · pay has no default rate or rounding, coin weight follows the purse', () => {
  const { a, deal, party, book } = setup()
  const pay: Move = { action: 'pay', amount: 3, currency: 1, recruit: true, pc: 'a' }
  expect(deal(pay).patches.a.wallet).toEqual([150, 1, 0])
  expect(deal({ ...pay, recruit: false }).patches.a.wallet).toEqual([100, 3, 0])
  expect(() => deal({ ...pay, currency: 0 })).toThrow(/1.5 cp/)
  expect(transaction(book, party, { ...pay, currency: 0 }, undefined, 2).patches.a.wallet).toEqual([
    102, 0, 0,
  ])
  expect(() => deal({ ...pay, amount: undefined })).toThrow()
  a.wallet = [0, 0, 1]
  expect(exchange(a, -110)).toEqual([90, 98, 0])
  expect(() => exchange(a, -10001)).toThrow()
  expect(weight({ ...a, wallet: [17, 0, 0] }) - weight(a)).toBeCloseTo(1)
})
test('p. 29 · loot earns 10% and only a successful Haggler gets half again', () => {
  const { a, party, book, deal } = setup()
  const sale: Move = { pc: 'a', action: 'sale', item: 'sword', amount: 100, qty: 1 }
  expect(deal(sale).patches.a.wallet).toEqual([110, 0, 0])
  const haggle: Move = { ...sale, action: 'haggle', skill: 'insight' }
  expect(() => moneyPlan(book, party, haggle)).toThrow()
  a.seasoned = true
  a.serviceFeats = [{ name: 'Haggler', id: 'haggler', choices: [], effect: '' }]
  expect(moneyPlan(book, party, haggle).plus).toEqual(['Haggler'])
  const opposed = { ...haggle, adjust: -1 }
  expect(moneyPlan(book, party, opposed).mode).toBe('normal')
  expect(moneyRoll(book, party, opposed, [22]).lines).toContain('Added 1 Snag · Even')
  const good = transaction(book, party, haggle, moneyRoll(book, party, haggle, [99, 22]))
  expect(good.patches.a.wallet).toEqual([115, 0, 0])
  expect(good.patches.a.stock?.find((x) => x.id === 'sword')?.quantity).toBe(0)
  expect(
    transaction(book, party, haggle, moneyRoll(book, party, haggle, [85, 92])).patches.a.wallet,
  ).toEqual([110, 0, 0])
  expect(inventory(a).find((x) => x.id === 'sword')?.quantity).toBe(1)
})
test.each([
  [11, 120],
  [24, 110],
  [82, 80],
  [99, 60],
])('p. 29 · gambling %i resolves net stakes with the lower skill', (n, end) => {
  const { a, party, book } = setup()
  const m: Move = { pc: 'a', action: 'gamble', skill: 'insight', amount: 20 }
  expect(moneyPlan(book, party, m).test.skill).toBe('guile')
  const res = transaction(book, party, m, moneyRoll(book, party, m, [n]))
  expect(res.patches.a.wallet).toEqual([end, 0, 0])
  expect(!!res.patches.a['skills.guile.advancement']).toBe(n > 40)
  a.skills.guile.rating = 75
  expect(moneyPlan(book, party, m).test.skill).toBe('insight')
})
test.each([
  [11, 7, 800, 0],
  [32, 89, 189, 0],
  [84, 0, 100, 0],
  [99, 9, 100, 900],
])('p. 29 · Command %i decides six-month savings and debts', (n, extra, balance, owed) => {
  const { a, book, party } = setup()
  const m: Move = { pc: 'a', action: 'savings', period: 1 }
  const result = moneyRoll(book, party, m, [n])
  expect(result.faces).toBe(n === 32 ? 100 : n === 84 ? 0 : 10)
  if (result.faces) expect(() => transaction(book, party, m, result)).toThrow()
  const patch = transaction(book, party, m, { ...result, extra: extra || undefined }).patches.a
  Object.assign(a, patch)
  expect(total(funds(a))).toBe(balance)
  expect(a.debts[0]?.cp ?? 0).toBe(owed)
  expect(() => moneyPlan(book, party, m)).toThrow(/six months/)
})
test('money tests spend one approach and respect stress limits', () => {
  const { a, book, party } = setup()
  const m: Move = { pc: 'a', action: 'gamble', amount: 20 }
  book.carry = -1
  expect(moneyPlan(book, party, m).options).toEqual(['snag', 'pay'])
  const result = transaction(book, party, m, moneyRoll(book, party, m, [13, 92]))
  expect(result.patches.a.wallet).toEqual([80, 0, 0])
  expect(result.book.carry).toBe(0)
  a.stress = 2
  expect(() => moneyPlan(book, party, { ...m, mode: 'pay' })).toThrow()
})
test('p. 35 · a losing drop pays each tied winner twice from the same purse', () => {
  const { party, deal } = setup()
  party.c = { ...party.a }
  const result = deal({
    action: 'tonk',
    amount: 10,
    group: ['a'],
    dropped: 'a',
    winners: ['b', 'c'],
  })
  expect(result.patches.a.wallet).toEqual([60, 0, 0])
  for (const k of ['b', 'c'])
    expect(total(result.patches[k].wallet!)).toBe(total(funds(party[k].s)) + 20)
})

test('a former owner proposes a choice without exposing sheet data or writing the mark', () => {
  const { party, book, a, b } = setup()
  const recorded = decision(book, party, users, awards).book
  a.squadSession = b.squadSession = 1
  const proposal = allocate(recorded, { a: party.a }, marks, true)
  expect(proposal.patches.b).toBeUndefined()
  expect(proposal.line).toContain('Flint')
  expect(JSON.stringify(recorded)).not.toContain('rating')
  b.skills.power.advancement = true
  expect(() => allocate(recorded, party, marks)).toThrow(/unchecked/)
})
test('forage can be shared in parts without charging anyone twice for a day', () => {
  const { book, party } = setup()
  const supplied = { ...book, finds: [{ source: 'Stitch', days: 2, meals: [['a']] }] }
  const feed: Move = { pc: 'b', action: 'feed', day: 0, index: 0, group: ['b'] }
  const next = transaction(supplied, party, feed).book
  expect(next.finds?.[0].meals).toEqual([['a', 'b']])
  expect(() => transaction(next, party, feed)).toThrow()
  expect(() => transaction(next, party, { ...feed, day: 2 })).toThrow()
})
test('a Tonk win doubles all payments and cannot stack with a losing drop', () => {
  const { party, deal } = setup()
  party.c = { ...party.a }
  const hand: Move = {
    action: 'tonk',
    pc: 'a',
    amount: 5,
    group: ['a', 'c'],
    winners: ['b'],
    tonk: true,
  }
  expect(deal(hand).patches.a.wallet?.[0]).toBe(90)
  expect(deal(hand).patches.c.wallet?.[0]).toBe(90)
  expect(() => deal({ ...hand, dropped: 'a' })).toThrow()
  expect(() => deal({ ...hand, winners: ['b', 'c'], group: ['a'] })).toThrow()
})
