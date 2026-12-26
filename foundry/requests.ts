// The table is a view of the same chat cards. Never copy chat HTML, blind
// rolls, the GM's private spell queue, or orders addressed to another user.
const labels = {
  proposal: 'Combat action',
  tacticRequest: 'Requested roll',
  tacticRoll: 'Delegated roll',
  casting: 'Spell',
  spellAsk: 'Spell response',
  spellReply: 'Spell reply',
  skillTest: 'Skill test',
  fieldOrder: 'Field test',
  moneyOrder: 'Money test',
  treatment: 'Care or group test',
  awardRequest: 'Session choices',
}
export type RequestKind = keyof typeof labels
type Viewer = { id: string; isGM: boolean }
type Envelope = {
  author?: Viewer
  blind?: boolean
  whisper?: string[]
  visible?: boolean
  isContentVisible?: boolean
  flags?: { 'black-company'?: Partial<Record<RequestKind, unknown>> }
}

const keys = Object.keys(labels) as RequestKind[]
export function requestKind(m: Envelope, user: Viewer) {
  if (!m.author || m.blind || m.visible === false || m.isContentVisible === false) return
  const flags = m.flags?.['black-company']
  if (!flags) return
  const open = keys.filter((k) => flags[k])
  if (open.length !== 1) return
  const key = open[0]
  if (key === 'spellAsk') {
    if (!m.author.isGM || !m.whisper?.includes(user.id)) return
  } else {
    if (m.whisper?.length) return
    if (key === 'tacticRequest' && !m.author.isGM) return
    if (!user.isGM && key !== 'tacticRequest' && m.author.id !== user.id) return
  }
  return key
}
export type PendingRow = {
  id: string
  kind: RequestKind
  who: string
  detail: string
  waiting: boolean
  actions: { label: string; run: () => Promise<unknown> }[]
}
export function requestTitle(row: PendingRow) {
  return labels[row.kind]
}
