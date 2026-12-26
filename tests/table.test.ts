import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { requestKind, type PendingRow, type RequestKind } from '../foundry/requests'
import { TableView } from '../foundry/table-view'

const gm = { id: 'gm', isGM: true }
const player = { id: 'a', isGM: false }
const other = { id: 'b', isGM: false }
const envelope = (kind: RequestKind, author = player) => ({
  author,
  flags: { 'black-company': { [kind]: {} } },
})
test('A review belongs to the GM and its sender, never an unrelated player', () => {
  for (const kind of [
    'fieldOrder',
    'proposal',
    'awardRequest',
    'moneyOrder',
    'treatment',
    'skillTest',
    'casting',
    'spellReply',
    'tacticRoll',
  ] as const) {
    const m = envelope(kind)
    expect(requestKind(m, gm)).toBe(kind)
    expect(requestKind(m, player)).toBe(kind)
    expect(requestKind(m, other)).toBeUndefined()
  }
})
test('Only the intended recipients see private GM requests', () => {
  const m = { ...envelope('spellAsk', gm), whisper: ['gm', 'a'] }
  expect(requestKind(m, gm)).toBe('spellAsk')
  expect(requestKind(m, player)).toBe('spellAsk')
  expect(requestKind(m, other)).toBeUndefined()
  expect(requestKind({ ...m, author: other }, player)).toBeUndefined()
  expect(requestKind({ ...m, whisper: [] }, player)).toBeUndefined()
  expect(requestKind(envelope('tacticRequest'), other)).toBeUndefined()
})
test('Private and ambiguous cards stay out of the request list', () => {
  const m = envelope('casting')
  for (const extra of [
    { blind: true },
    { visible: false },
    { isContentVisible: false },
    { whisper: ['gm'] },
    { author: undefined },
    { flags: { 'black-company': { casting: {}, proposal: {} } } },
    { flags: { 'black-company': { spellQueue: 'private' } } },
  ]) {
    expect(requestKind({ ...m, ...extra }, gm)).toBeUndefined()
  }
})
const render = (rows: PendingRow[], view = player) =>
  renderToStaticMarkup(
    createElement(TableView, {
      gm: view.isGM,
      rows,
      error: () => {},
      squad: async () => {},
      activeGM: 'Keeper',
    }),
  )
test('A waiting player sees their own status without a GM action or an inflated count', () => {
  const row: PendingRow = {
    id: 'x',
    kind: 'fieldOrder',
    who: '<Stitch>',
    detail: 'Lore',
    waiting: true,
    actions: [],
  }
  const output = render([row])
  expect(output).toContain('Waiting for GM review')
  expect(output).toContain('Requests · 0')
  expect(output).not.toContain('Review field result')
  expect(output).toContain('&lt;Stitch&gt;')
  expect(output).not.toContain('<Stitch>')
  const review = render(
    [{ ...row, waiting: false, actions: [{ label: 'Review field result', run: async () => {} }] }],
    gm,
  )
  expect(review).toContain('Requests · 1')
  expect(review).toContain('Review field result')
  expect(review).not.toContain('Waiting for a player')
})
