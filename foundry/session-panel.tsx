import { useState } from 'react'
import { cap, skills, type Skill } from '../src/rules/tables'
import { questions } from './campaign'
import { blocked } from './play'
import { played, sessionDone, type Played, type Choice, type Session } from './session'
import type { View } from './squad-sheet'

function Picks({
  view: v,
  row,
  session: s,
}: {
  view: View
  row: Session['players'][number]
  session: Session
}) {
  const [draft, set] = useState<Choice[]>([null, null, null])
  const editable = !row.choices && (v.gm || v.user === row.player)
  const choices = row.choices ?? draft
  const [submitted, sent] = useState(false)
  return (
    <section>
      <div className="bc-heading">
        <h3>{row.name}</h3>
        <small>{row.choices ? 'Recorded' : 'Awaiting choices'}</small>
      </div>
      <p>{row.ids.map((k) => v.party[k]?.name ?? s.names[k]).join(' → ')}</p>
      {s.votes.map((yes, i) => {
        if (!yes) return null
        const c = choices[i]
        const label = questions[i].split(' ·')[0]
        return (
          <div key={i} className="bc-row">
            <strong>{label}</strong>
            {editable ? (
              <select
                aria-label={row.name + ' · ' + label}
                value={c ? c.pc + '/' + c.skill : ''}
                onChange={(e) => {
                  const [pc, skill] = e.target.value.split('/')
                  set(
                    draft.map((old, j) =>
                      j !== i ? old : pc ? { pc, skill: skill as Skill } : null,
                    ),
                  )
                  sent(false)
                }}
              >
                <option value="">Decline this mark</option>
                {row.ids.map((k) => {
                  const a = v.party[k]
                  return (
                    <optgroup
                      key={k}
                      label={s.names[k]}
                      disabled={
                        a && (a.combat || blocked(a.s) || a.s.stress === 5 || a.s.damage === 5)
                      }
                    >
                      {skills
                        .filter(
                          (skill) =>
                            !a?.s.skills[skill].advancement &&
                            !choices.some((x, j) => j !== i && x?.pc === k && x.skill === skill),
                        )
                        .map((skill) => (
                          <option key={skill} value={k + '/' + skill}>
                            {s.names[k]} · {cap(skill)}{' '}
                            {a ? a.s.skills[skill].rating + '%' : '· GM checks'}
                          </option>
                        ))}
                    </optgroup>
                  )
                })}
              </select>
            ) : (
              <span>
                {c
                  ? (v.party[c.pc]?.name ?? s.names[c.pc]) + ' · ' + cap(c.skill)
                  : row.choices
                    ? 'Declined'
                    : 'Pending'}
              </span>
            )}
          </div>
        )
      })}
      {editable && (
        <>
          {row.ids.some((k) => !v.party[k]) && (
            <p>The GM will check availability on former sheets. Ratings stay private.</p>
          )}
          {row.ids.some((k) => v.party[k] && blocked(v.party[k].s)) && (
            <small>Conditions prevent new marks for some soldiers.</small>
          )}
          <button
            className="bc-primary"
            onClick={async () => {
              if (await v.act({ kind: 'marks', player: row.player, number: s.number, choices }))
                sent(!v.gm)
            }}
          >
            {v.gm ? 'Record choices' : submitted ? 'Resend choices' : 'Send choices to GM'}
          </button>
        </>
      )}
    </section>
  )
}
export function Awards(v: View) {
  const { party, ids, book, players, gm, act } = v
  const [votes, setVotes] = useState([false, false, false])
  const [roster, setRoster] = useState<Played[] | null>(null)
  const [local, setLocal] = useState('')
  const s = book.session
  const guess = players.reduce((list, u) => played(list, u.id, u.actor), book.played ?? [])
  const rows =
    roster ??
    guess
      .map((p) => ({ ...p, ids: p.ids.filter((k) => party[k]) }))
      .filter((p) => players.some((u) => u.id === p.player))
  const selected = rows.filter((r) => r.ids.length)
  const assigned = [...new Set(s?.players.flatMap((p) => p.ids) ?? [])]
  const name = (id: string) => players.find((u) => u.id === id)?.name ?? id.slice(6)
  return (
    <>
      <section>
        <div className="bc-heading">
          <h3>Session {s?.number ?? (book.lastSession ?? 0) + 1}</h3>
          <small>One choice per player for each unanimous yes</small>
        </div>
        {questions.map((q, i) => (
          <label className="bc-check" key={q}>
            {gm && !s ? (
              <input
                type="checkbox"
                checked={votes[i]}
                onChange={() => setVotes(votes.map((x, j) => (j === i ? !x : x)))}
              />
            ) : (
              s && <b>{s.votes[i] ? 'Yes' : 'No'}</b>
            )}
            {q}
          </label>
        ))}
        {!s && (
          <p>
            {gm
              ? 'Confirm who played each soldier. Handover and current assignments are shown as a starting point. Clear soldiers who were only in reserve.'
              : 'The GM records the unanimous answers here.'}
          </p>
        )}
      </section>
      {s ? (
        <>
          {s.players.map((row) => (
            <Picks key={row.player} view={v} row={row} session={s} />
          ))}
          <section>
            <div className="bc-heading">
              <h3>Soldier reviews</h3>
            </div>
            {assigned.map((k) => {
              const p = party[k]
              return (
                p && (
                  <div key={k} className="bc-row">
                    <b>{p.name}</b>
                    <small>
                      {p.s.squadSession
                        ? p.s.review.length
                          ? 'Review gains'
                          : skills.filter((x) => p.s.skills[x].advancement).length + ' marked'
                        : p.s.damage === 5
                          ? 'Slain'
                          : 'Finished'}
                    </small>
                    <button onClick={() => v.open(k).catch(v.error)}>Open sheet</button>
                  </div>
                )
              )
            })}
            <p>
              Open each soldier’s Session tab to roll marked skills. The GM can review a former
              soldier.
            </p>
            {gm && (
              <button
                disabled={!sessionDone(book, party)}
                onClick={() => act({ kind: 'closeSession' })}
              >
                Close session
              </button>
            )}
          </section>
        </>
      ) : (
        gm && (
          <section>
            <div className="bc-heading">
              <h3>Players and soldiers</h3>
              <small>{selected.length} participating</small>
            </div>
            {rows.map(({ player, ids: chosen }) => (
              <div key={player} className="bc-row">
                <strong>{name(player)}</strong>
                <div className="bc-line">
                  {ids.map((k) => (
                    <label className="bc-check" key={k}>
                      <input
                        type="checkbox"
                        checked={chosen.includes(k)}
                        onChange={() =>
                          setRoster(
                            rows.map((p) =>
                              p.player !== player
                                ? p
                                : {
                                    player,
                                    ids: chosen.includes(k)
                                      ? chosen.filter((x) => x !== k)
                                      : [...chosen, k],
                                  },
                            ),
                          )
                        }
                      />
                      {party[k].name}
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <div className="bc-line">
              <input
                aria-label="Player at table"
                placeholder="Player without a login"
                value={local}
                maxLength={60}
                onChange={(e) => setLocal(e.target.value)}
              />
              <button
                disabled={
                  !local.trim() ||
                  rows.some((p) => name(p.player).toLowerCase() === local.trim().toLowerCase())
                }
                onClick={() => {
                  setRoster([...rows, { player: 'local:' + local.trim(), ids: [] }])
                  setLocal('')
                }}
              >
                Add player
              </button>
              {roster && <button onClick={() => setRoster(null)}>Reset to handovers</button>}
            </div>
            <button
              className="bc-primary"
              disabled={!selected.length}
              onClick={async () => {
                if (await act({ kind: 'awards', votes, players: selected })) {
                  setRoster(null)
                  setVotes([false, false, false])
                }
              }}
            >
              Record squad decision
            </button>
          </section>
        )
      )}
    </>
  )
}
