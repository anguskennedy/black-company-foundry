import { cap, skills, type Skill } from '../src/rules/tables'
import { questions, type Party } from './campaign'
import { blocked } from './play'
import { record, type RecordBook } from './field'
import type { Patch } from './sorcery'

export type Player = { id: string; name: string; actor: string }
export type Played = { player: string; ids: string[] }
export type Choice = { pc: string; skill: Skill } | null
export type Session = {
  number: number
  votes: boolean[]
  names: Record<string, string>
  players: (Played & { name: string; choices?: Choice[] })[]
}
export type Decision = { kind: 'awards'; votes: boolean[]; players: Played[] }
export type Selection = { kind: 'marks'; number: number; player: string; choices: Choice[] }
export function played(list: Played[] = [], player: string, ...ids: string[]) {
  const other = list.filter((x) => x.player !== player)
  const all = [...(list.find((x) => x.player === player)?.ids ?? []), ...ids].filter(Boolean)
  return [...other, { player, ids: [...new Set(all)] }]
}
export const awaiting = (b: RecordBook, pc: string) =>
  b.session?.players.filter((p) => p.ids.includes(pc) && !p.choices).map((p) => p.name) ?? []
export const sessionDone = (b: RecordBook, party: Party) =>
  b.session?.players.every(
    (p) => p.choices && p.ids.every((k) => !party[k]?.s.squadSession || party[k].s.damage === 5),
  )
export function decision(b: RecordBook, party: Party, users: Player[], order: Decision) {
  const { votes, players } = order
  if (b.session) throw Error('Finish the current session before recording another decision.')
  if (
    !Array.isArray(players) ||
    !players.length ||
    new Set(players.map((p) => p.player)).size !== players.length ||
    !Array.isArray(votes) ||
    votes.length !== questions.length ||
    votes.some((v) => typeof v !== 'boolean')
  )
    throw Error('Check players and all three answers.')
  const number = (b.lastSession ?? 0) + 1
  const patches: Record<string, Patch> = {}
  const rows = players.map(({ player, ids }) => {
    const name =
      users.find((u) => u.id === player)?.name ??
      (player.startsWith('local:') ? player.slice(6).trim() : '')
    if (!name || !Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length)
      throw Error('Confirm the soldiers played by each participant.')
    for (const id of ids) {
      if (!Object.hasOwn(party, id)) throw Error('Check the session roster.')
      const { s, combat } = party[id]
      if (combat || s.review.length || s.sessionAwards.length || s.squadSession)
        throw Error('Finish combat or the earlier review for ' + party[id].name + '.')
      if (s.damage !== 5) patches[id] = { squadSession: number }
    }
    return { player, name, ids, choices: votes.some(Boolean) ? undefined : votes.map(() => null) }
  })
  const names = Object.fromEntries(rows.flatMap((p) => p.ids.map((k) => [k, party[k].name])))
  const line =
    'Session ' +
    number +
    ' · ' +
    questions.map((q, i) => q.split(' ·')[0] + (votes[i] ? ' yes' : ' no')).join(' · ') +
    ' · ' +
    rows.map((p) => p.name + ' (' + p.ids.map((k) => party[k].name).join(', ') + ')').join(' · ')
  return {
    book: record(b, line, {
      session: { number, votes, players: rows, names },
      played: [],
      lastSession: number,
    }),
    patches,
    line,
  }
}

export function allocate(b: RecordBook, party: Party, order: Selection, proposal = false) {
  const session = b.session
  const { number, player, choices } = order
  const row = session?.players.find((x) => x.player === player)
  if (!session || session.number !== number || !row || row.choices)
    throw Error('This player’s choices are already recorded or expired.')
  if (!Array.isArray(choices) || choices.length !== session.votes.length)
    throw Error('Review each question.')
  const patches: Record<string, Patch> = {}
  const lines: string[] = []
  for (const [i, c] of choices.entries()) {
    if (!session.votes[i] && c !== null) throw Error('Only unanimous answers grant a choice.')
    if (!session.votes[i]) continue
    const question = questions[i].split(' ·')[0]
    if (c === null) {
      lines.push(question + ' declined')
      continue
    }
    if (!c || !row.ids.includes(c.pc) || !skills.includes(c.skill))
      throw Error('Choose a soldier this player played and a valid skill.')
    const k = 'skills.' + c.skill + '.advancement'
    if (choices.slice(0, i).some((x) => x?.pc === c.pc && x.skill === c.skill))
      throw Error('Choose a different unchecked skill for each mark.')
    // Handover may have restored the original sheet permissions. The GM checks that sheet.
    if (proposal && !Object.hasOwn(party, c.pc)) {
      lines.push(question + ' · ' + session.names[c.pc] + ' · ' + cap(c.skill))
      continue
    }
    if (!Object.hasOwn(party, c.pc)) throw Error('Check this soldier with the GM.')
    const { s, combat, name } = party[c.pc]
    if (
      combat ||
      s.review.length ||
      s.squadSession !== number ||
      s.damage === 5 ||
      s.stress === 5 ||
      blocked(s)
    )
      throw Error(name + ' cannot receive a mark now.')
    if (s.skills[c.skill].advancement)
      throw Error('Choose a different unchecked skill for each mark.')
    patches[c.pc] = { ...patches[c.pc], [k]: true }
    lines.push(question + ' · ' + name + ' · ' + cap(c.skill))
  }
  const line = 'Session ' + number + ' · ' + row.name + ' · ' + lines.join(' · ')
  const players = session.players.map((p) =>
    p === row
      ? { ...p, choices: choices.map((c) => (c ? { pc: c.pc, skill: c.skill } : null)) }
      : p,
  )
  return { book: record(b, line, { session: { ...session, players } }), patches, line }
}
