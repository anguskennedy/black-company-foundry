import { useState } from 'react'
import { cap, skills, type Skill } from '../src/rules/tables'
import { questions, type Party } from './campaign'
import {
  hazards,
  initialAttempt,
  method,
  planAttempt,
  scope,
  type Attempt,
  type Mission,
  type RecordBook,
} from './field'
import { able, damage, modes, stresses, usesShield, type Live } from './play'
import { inventory, weight } from './service'
import { weaponsFor, wornName, weaponKey } from './equipment'

type Order =
  | { kind: 'duty'; pc: string }
  | { kind: 'handover'; player: string; target: string }
  | { kind: 'start'; name: string; goal: number }
  | { kind: 'approach'; skill: Skill; how: Mission['approach'] }
  | { kind: 'progress'; change: 1 | -1 | 'complete' | 'abandon' }
  | { kind: 'roll'; move: Attempt }
  | { kind: 'luck' | 'used' }
  | { kind: 'awards'; votes: boolean[]; ids: string[] }
  | { kind: 'intel' | 'note'; text: string }

type Props = {
  party: Party
  players: { name: string; id: string; actor: string }[]
  book: RecordBook
  gm: boolean
  intel: string
  preferred?: string
  run: (order: Order) => Promise<unknown>
  open: (id: string) => Promise<unknown>
  error: (e: unknown) => void
}
type View = Omit<Props, 'run'> & {
  duty: string[]
  ids: string[]
  act: (o: Order) => Promise<boolean>
}
const pages = ['Squad', 'Objective', 'Hazards', 'Session', 'Annals']
function gear(s: Live) {
  const ids = new Set(weaponsFor(s).map((w) => weaponKey(w.id)))
  const stock = inventory(s).filter((w) => ids.has(w.id) && w.quantity > 0)
  return [wornName(s), usesShield(s) ? 'Shield' : '', ...stock.map((w) => w.name)]
    .filter(Boolean)
    .join(' · ')
}
function Roster({ players, ids, party, duty, gm, open, act, error }: View) {
  const [chosen, setChosen] = useState('')
  const [target, setTarget] = useState('')
  const user = players.find((p) => p.id === chosen) ?? players[0]
  const available = ids.filter((k) => able(party[k].s) && !players.some((p) => p.actor === k))
  const invalid =
    !user ||
    !!(user.actor && !party[user.actor]) ||
    (target ? !available.includes(target) : !user.actor)
  return (
    <>
      {gm && !!players.length && (
        <section>
          <div className="bc-heading">
            <h3>Player handover</h3>
            <small>Review ownership before assigning</small>
          </div>
          <div className="bc-line">
            <label>
              Player
              <select
                value={user.id}
                onChange={(e) => {
                  setChosen(e.target.value)
                  setTarget('')
                }}
              >
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ·{' '}
                    {party[p.actor]?.name ?? (p.actor ? 'Other character' : 'Unassigned')}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Assign
              <select value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">{user.actor ? 'Return to reserve' : 'Select soldier'}</option>
                {available.map((k) => (
                  <option key={k} value={k}>
                    {party[k].name}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="bc-primary"
              disabled={invalid}
              onClick={async () => {
                if (await act({ kind: 'handover', player: user.id, target })) setTarget('')
              }}
            >
              Review handover
            </button>
          </div>
        </section>
      )}
      {!ids.length && (
        <p>
          No visible soldiers. The GM can add soldiers in Actors and grant Observer access to the
          squad.
        </p>
      )}
      {[duty, ids.filter((k) => !duty.includes(k))].map(
        (group, i) =>
          !!group.length && (
            <section key={i}>
              <div className="bc-heading">
                <h3>{i ? 'Reserve' : 'On duty'}</h3>
                <small>
                  {group.length} {group.length === 1 ? 'soldier' : 'soldiers'}
                </small>
              </div>
              {group.map((k) => {
                const { s, name, combat } = party[k]
                const player = players
                  .filter((p) => p.actor === k)
                  .map((p) => p.name)
                  .join(', ')
                const state = [
                  damage[s.damage],
                  stresses[s.stress],
                  s.unconscious ? 'Unconscious' : '',
                  s.recovery ? 'In recovery' : '',
                  ...Object.keys(s.conditions).filter(
                    (key) => s.conditions[key as keyof typeof s.conditions],
                  ),
                  combat ? 'In combat' : '',
                ].filter(Boolean)
                return (
                  <div className="bc-soldier-row" key={k}>
                    <div>
                      <button className="bc-soldier-open" onClick={() => open(k).catch(error)}>
                        {name}
                      </button>
                      <small>
                        {[s.enlistment.rank || 'Soldier', player].filter(Boolean).join(' · ')}
                      </small>
                    </div>
                    <div>
                      <strong>{state.join(' · ')}</strong>
                      <small>
                        {gear(s)} · {weight(s)} lb
                      </small>
                    </div>
                    {gm && !player && (
                      <button onClick={() => act({ kind: 'duty', pc: k })}>
                        {i ? 'Call up' : 'Stand down'}
                      </button>
                    )}
                  </div>
                )
              })}
            </section>
          ),
      )}
      {!!ids.length && (
        <small>
          Open a name to manage the soldier. Use squad Luck when the reserves lend a hand.
        </small>
      )}
    </>
  )
}
function Approach({ o, act }: { o: Mission; act: View['act'] }) {
  const [skill, setSkill] = useState(o.skill)
  const [how, setHow] = useState(o.approach)
  return (
    <div className="bc-line">
      <label>
        Next use of
        <select value={skill} onChange={(e) => setSkill(e.target.value as Skill)}>
          {skills.map((k) => (
            <option key={k} value={k}>
              {cap(k)}
            </option>
          ))}
        </select>
      </label>
      <select
        aria-label="Approach"
        value={how}
        onChange={(e) => setHow(e.target.value as Mission['approach'])}
      >
        <option value="ordinary">Ordinary</option>
        <option value="best">Best · bonus intel</option>
        <option value="worst">Worst · Snag and risky intel</option>
      </select>
      <button
        disabled={how === o.approach && (how === 'ordinary' || o.skill === skill)}
        onClick={() => act({ kind: 'approach', skill, how })}
      >
        Set approach
      </button>
    </div>
  )
}
function Objective(v: View) {
  const { book, gm, act } = v
  const [name, setName] = useState('')
  const [goal, setGoal] = useState(3)
  const o = book.objective
  if (!o)
    return (
      <section>
        <div className="bc-heading">
          <h3>New objective</h3>
          <small>Outside combat</small>
        </div>
        {gm ? (
          <div className="bc-line">
            <label className="bc-target">
              Task
              <input
                value={name}
                maxLength={80}
                placeholder="What must the squad achieve?"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Successes
              <input
                type="number"
                min={1}
                max={999}
                value={goal || ''}
                onChange={(e) => setGoal(Number(e.target.value))}
              />
            </label>
            <button
              className="bc-primary"
              disabled={!name.trim() || goal < 1 || goal > 999 || !Number.isInteger(goal)}
              onClick={() => act({ kind: 'start', name, goal })}
            >
              Start objective
            </button>
          </div>
        ) : (
          <p>The GM can start an objective here.</p>
        )}
        <p>
          Brief tasks need one success, extended tasks need two to four and prolonged tasks need
          five or more.
        </p>
      </section>
    )
  return (
    <>
      <section>
        <div className="bc-heading">
          <h3>{o.name}</h3>
          <strong>
            {scope(o.goal)} · {o.progress} / {o.goal}
          </strong>
        </div>
        <progress value={o.progress} max={o.goal} aria-label="Successes" />
        {gm && (
          <div className="bc-line">
            <button disabled={!o.progress} onClick={() => act({ kind: 'progress', change: -1 })}>
              − Success
            </button>
            <button
              disabled={o.progress === o.goal}
              onClick={() => act({ kind: 'progress', change: 1 })}
            >
              + Success
            </button>
            {o.progress === o.goal ? (
              <button
                className="bc-primary"
                onClick={() => act({ kind: 'progress', change: 'complete' })}
              >
                Complete objective
              </button>
            ) : (
              <button onClick={() => act({ kind: 'progress', change: 'abandon' })}>
                Abandon objective
              </button>
            )}
          </div>
        )}
        {o.progress < o.goal && (
          <>
            {o.approach !== 'ordinary' && (
              <p>
                <strong>{cap(o.approach)} approach</strong> · Next {cap(o.skill)} attempt on this
                objective
              </p>
            )}
            {gm && <Approach key={o.approach + o.skill} o={o} act={act} />}
          </>
        )}
      </section>
      {o.progress < o.goal && <FieldTest {...v} hazard={false} />}
    </>
  )
}
function FieldTest({
  book,
  party,
  ids,
  duty,
  act,
  gm,
  hazard,
  preferred,
}: View & { hazard: boolean }) {
  const candidates = ids.filter((k) => able(party[k].s) && !party[k].combat)
  const rollers = candidates.filter((k) => party[k].owned)
  const [form, set] = useState<Attempt>({
    ...initialAttempt,
    ...(hazard ? { hazard: 'march', skill: hazards.march.skill } : {}),
  })
  const edit = (p: Partial<Attempt>) =>
    set((x) => ({ ...x, ...p, ...(p.pc || p.skill ? { context: [] } : {}) }))
  const pc = rollers.includes(form.pc)
    ? form.pc
    : preferred && rollers.includes(preferred)
      ? preferred
      : (rollers.find((k) => duty.includes(k)) ?? rollers[0] ?? '')
  const others = candidates.filter((k) => k !== pc)
  const move = {
    ...form,
    pc,
    participants: [pc, ...(hazard ? [] : others.filter((k) => form.participants.includes(k)))],
  }
  const d = hazards[move.hazard]
  let plan: ReturnType<typeof planAttempt> | undefined,
    issue = ''
  try {
    plan = planAttempt(book, party, move)
  } catch (e) {
    issue = (e as Error).message
  }
  const skillsHere = d ? [d.skill, ...(d.other ? [d.other] : [])] : skills
  const s = party[pc]?.s
  return (
    <section>
      <div className="bc-heading">
        <h3>{hazard ? 'Field hazard' : 'Attempt'}</h3>
        <small>{gm ? 'Roll and apply' : 'Roll for GM review'}</small>
      </div>

      {!pc ? (
        <p>No available soldiers under your control outside combat.</p>
      ) : (
        <>
          <div className="bc-line">
            <label>
              Roller
              <select
                value={pc}
                onChange={(e) =>
                  edit({ pc: e.target.value, participants: [], pay: false, armour: false })
                }
              >
                {rollers.map((k) => (
                  <option key={k} value={k}>
                    {party[k].name}
                  </option>
                ))}
              </select>
            </label>
            {hazard && (
              <label>
                Hazard
                <select
                  value={move.hazard}
                  onChange={(e) =>
                    edit({
                      hazard: e.target.value,
                      skill: hazards[e.target.value].skill,
                      armour: false,
                      pay: false,
                    })
                  }
                >
                  {Object.entries(hazards).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Skill
              <select
                value={move.skill}
                disabled={skillsHere.length === 1}
                onChange={(e) => edit({ skill: e.target.value as Skill })}
              >
                {skillsHere.map((k) => (
                  <option key={k} value={k}>
                    {cap(k)} · {s.skills[k].rating}%
                  </option>
                ))}
              </select>
            </label>
            {!hazard && <strong>{method(move.skill)}</strong>}
          </div>
          {!hazard && !!others.length && (
            <div className="bc-line">
              <strong>Also taking part</strong>
              {others.map((k) => (
                <label className="bc-check" key={k}>
                  <input
                    type="checkbox"
                    checked={move.participants.includes(k)}
                    onChange={(e) =>
                      edit({
                        participants: e.target.checked
                          ? [...form.participants, k]
                          : form.participants.filter((id) => id !== k),
                      })
                    }
                  />
                  {party[k].name} · {party[k].s.skills[move.skill].rating}%
                </label>
              ))}
            </div>
          )}
          <div className="bc-line">
            <label>
              Situation
              <select
                disabled={!gm}
                value={move.adjust}
                onChange={(e) => edit({ adjust: Number(e.target.value) })}
              >
                {[-3, -2, -1, 0, 1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    {n === 0
                      ? 'Even'
                      : Math.abs(n) +
                        ' ' +
                        (n > 0 ? 'Edge' : 'Snag') +
                        (Math.abs(n) > 1 ? 's' : '')}
                  </option>
                ))}
              </select>
            </label>
            {plan && !plan.fixed && plan.net > 0 && plan.net < 3 && s.stress < 4 && (
              <label className="bc-check">
                <input
                  type="checkbox"
                  checked={move.edge}
                  onChange={(e) => edit({ edge: e.target.checked })}
                />
                Risk stress for Edge
              </label>
            )}
            {plan && !plan.fixed && plan.net < 0 && plan.net > -3 && s.stress < 2 && (
              <label className="bc-check">
                <input
                  type="checkbox"
                  checked={move.pay}
                  onChange={(e) => edit({ pay: e.target.checked })}
                />
                Take stress to cancel Snag
              </label>
            )}
            {d?.outcomes.some((x) => x.hit) && s.worn && (
              <label className="bc-check">
                <input
                  type="checkbox"
                  checked={move.armour}
                  onChange={(e) => edit({ armour: e.target.checked })}
                />
                Apply armour with GM approval
              </label>
            )}
          </div>
          {plan && plan.options.length > 0 && (
            <div className="bc-line">
              {plan.options.map((x) => (
                <label className="bc-check" key={x.name}>
                  <input
                    type="checkbox"
                    checked={!!move.context?.includes(x.name)}
                    onChange={(e) =>
                      edit({
                        context: e.target.checked
                          ? [...(move.context ?? []), x.name]
                          : move.context?.filter((k) => k !== x.name),
                      })
                    }
                  />
                  {x.name} · {x.label} ({x.value > 0 ? 'Edge' : 'Snag'})
                </label>
              ))}
            </div>
          )}
          {issue && (
            <div role="alert" className="bc-warning">
              {issue}
              {!!move.context?.length && (
                <button onClick={() => edit({ context: [] })}>Clear circumstances</button>
              )}
            </div>
          )}
          {plan && (
            <>
              <div className="bc-proposal">
                <strong>
                  {plan.title} · {cap(move.skill)} {plan.test.rating}% · {modes[plan.mode]}
                </strong>
                {plan.notes.map((n, i) => (
                  <div key={i}>{n}</div>
                ))}
                {plan.outcomes &&
                  ['Critical success', 'Success', 'Failure', 'Critical failure'].map((name, i) => (
                    <div className="bc-row" key={i}>
                      <span>{name}</span>
                      <strong>{plan.outcomes![3 - i]}</strong>
                    </div>
                  ))}
              </div>
              <button
                className="bc-primary"
                onClick={() => {
                  act({ kind: 'roll', move })
                  edit({ adjust: 0 })
                }}
              >
                {gm ? 'Roll and apply' : 'Roll for GM review'}
              </button>
            </>
          )}
        </>
      )}
      {hazard && (
        <p>
          Resolve each exposed soldier separately. Use the soldier’s Trauma controls for shocks and
          the combat board for ambushes.
        </p>
      )}
    </section>
  )
}
function Awards({ party, ids, duty, gm, act, open, error }: View) {
  const [votes, setVotes] = useState([false, false, false])
  const [choices, setChoices] = useState(duty)
  const eligible = ids.filter((k) => {
    const { s, combat } = party[k]
    return !combat && s.damage < 5 && s.stress < 5 && !s.review.length && !s.sessionAwards.length
  })
  const selected = choices.filter((k) => eligible.includes(k))
  return (
    <>
      <section>
        <div className="bc-heading">
          <h3>End of session</h3>
          <small>One decision for the squad</small>
        </div>
        <p>
          Mark each unanimous yes. Each recipient can choose one different unchecked skill per yes
          on their Session tab.
        </p>
        {questions.map((q, i) => (
          <label className="bc-check" key={q}>
            {gm && (
              <input
                type="checkbox"
                checked={votes[i]}
                onChange={() => setVotes(votes.map((x, j) => (j === i ? !x : x)))}
              />
            )}
            {q}
          </label>
        ))}
      </section>
      <section>
        <div className="bc-heading">
          <h3>Participants</h3>
          <small>{gm && selected.length + ' selected'}</small>
        </div>
        {ids.map((k) => {
          const { s, name, combat } = party[k]
          return (
            <div key={k} className="bc-row">
              <label className="bc-check">
                {gm && (
                  <input
                    type="checkbox"
                    disabled={!eligible.includes(k)}
                    checked={selected.includes(k)}
                    onChange={(e) =>
                      setChoices(
                        e.target.checked
                          ? [...choices.filter((x) => x !== k), k]
                          : choices.filter((x) => x !== k),
                      )
                    }
                  />
                )}
                {name}
              </label>
              {s.sessionAwards.length || s.review.length ? (
                <button onClick={() => open(k).catch(error)}>
                  {s.review.length
                    ? 'Review advancement'
                    : 'Choose marks · ' + s.sessionAwards.filter(Boolean).length}
                </button>
              ) : (
                <small>
                  {combat ? 'In combat' : eligible.includes(k) ? 'Available' : 'Unavailable'}
                </small>
              )}
            </div>
          )
        })}
        {gm && (
          <button
            className="bc-primary"
            disabled={!selected.length}
            onClick={async () => {
              if (await act({ kind: 'awards', votes, ids: selected })) {
                setVotes([false, false, false])
                setChoices([])
              }
            }}
          >
            Record squad decision
          </button>
        )}
      </section>
    </>
  )
}
function Annals({ gm, intel, act, book }: View) {
  const [text, setText] = useState('')
  const [notes, setNotes] = useState(intel)
  return (
    <>
      {gm && (
        <section>
          <div className="bc-heading">
            <h3>Intelligence</h3>
            <small>Private to this GM</small>
          </div>
          <textarea
            aria-label="Private intelligence"
            placeholder="Keep the truth of risky intelligence here."
            value={notes}
            maxLength={8000}
            onChange={(e) => setNotes(e.target.value)}
          />
          <button disabled={notes === intel} onClick={() => act({ kind: 'intel', text: notes })}>
            Save private notes
          </button>
        </section>
      )}
      <section>
        <div className="bc-heading">
          <h3>Squad annals</h3>
          <small>Visible to all players</small>
        </div>
        {gm && (
          <>
            <textarea
              aria-label="Shared note"
              placeholder="Record a discovery or a ruling for the squad."
              value={text}
              maxLength={600}
              onChange={(e) => setText(e.target.value)}
            />
            <button
              disabled={!text.trim()}
              onClick={async () => {
                if (await act({ kind: 'note', text })) setText('')
              }}
            >
              Add shared note
            </button>
          </>
        )}
        {[...book.history].reverse().map((entry, i) => (
          <div className="bc-entry" key={book.history.length - i}>
            {entry}
          </div>
        ))}
        {!book.history.length && <p>No entries yet.</p>}
      </section>
    </>
  )
}
export function SquadSheet(props: Props) {
  const [page, show] = useState('Squad')
  const [busy, setBusy] = useState(false)
  const ids = Object.keys(props.party).sort((a, b) =>
    props.party[a].name.localeCompare(props.party[b].name),
  )
  const duty = ids.filter(
    (k) => props.book.duty.includes(k) || props.players.some((p) => p.actor === k),
  )
  const act = async (o: Order) => {
    setBusy(true)
    try {
      return (await props.run(o)) !== false
    } catch (e) {
      props.error(e)
      return false
    } finally {
      setBusy(false)
    }
  }
  const view = { ...props, duty, ids, act }
  return (
    <div className="bc-paper bc-patrol">
      <div className="bc-head">
        <div className="bc-identity">
          <span className="bc-crest" />
          <div>
            <h3>
              {duty.length} on duty · {ids.length - duty.length} in reserve
            </h3>
            <h2>Squad and field play</h2>
          </div>
        </div>
        <button disabled={busy} onClick={() => act({ kind: 'luck' })}>
          Squad Luck · 50%
        </button>
      </div>
      <nav aria-label="Squad sections">
        {pages.map((p) => (
          <button key={p} disabled={busy} aria-pressed={p === page} onClick={() => show(p)}>
            {p}
          </button>
        ))}
      </nav>
      <div key={page} className="bc-scroll">
        <div className="bc-flow bc-campaign" inert={busy}>
          {props.book.carry !== 0 && (
            <div className="bc-line bc-proposal">
              <strong>{props.book.carry === 1 ? 'Edge' : 'Snag'} · Next skill test</strong>
              {props.gm && (
                <button onClick={() => act({ kind: 'used' })}>Used outside Foundry</button>
              )}
            </div>
          )}
          {page === 'Squad' ? (
            <Roster {...view} />
          ) : page === 'Objective' ? (
            <Objective {...view} />
          ) : page === 'Hazards' ? (
            <FieldTest {...view} hazard />
          ) : page === 'Session' ? (
            <Awards {...view} />
          ) : (
            <Annals {...view} />
          )}
        </div>
      </div>
    </div>
  )
}
