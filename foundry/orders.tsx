import { useState } from 'react'
import { Shield, Users, Swords } from 'lucide-react'
import { brief, counted, criteria, hostile, sides, type Objective, type Side } from './objectives'
import { damage } from './play'
import { wornArmour } from './equipment'
import { attacksFull, turn, type Fight, type Roster, type Ruling } from './skirmish'

type Candidate = {
  id: string
  name: string
  kind: string
  img: string
  side: Side | 'exclude'
  existing: boolean
  shared: boolean
}
type Props = {
  scene: string
  candidates: Candidate[]
  fight?: Fight
  save: (options: {
    objective: Objective
    goal: number
    roles: Record<string, Side | 'exclude'>
    reset: boolean
    unlink: boolean
  }) => Promise<void>
  cancel: () => void
  error: (e: unknown) => void
}
const explain = {
  manual: 'Only the GM decides success, failure or abandonment.',
  progress: 'Use +1 success for actions that advance the objective. Hits alone do not count.',
  attacks: 'Company attack successes count. Other contributions can be awarded by the GM.',
  eliminate: 'The Company wins when the opposition has no active combatants.',
  rounds: 'Complete the chosen number of rounds with at least one Company combatant standing.',
  rout: 'Reach the attack target or put every opponent out of the fight.',
}
export function Orders({ scene, candidates, fight, save, cancel, error }: Props) {
  const [o, edit] = useState<Objective>(
    fight ? brief(fight) : { name: '', detail: '', rule: 'manual', result: '' },
  )
  const [goal, setGoal] = useState(fight?.goal ?? 4)
  const [reset, setReset] = useState(false)
  const [roles, assign] = useState<Record<string, Candidate['side']>>(() =>
    Object.fromEntries(candidates.map((c) => [c.id, c.side])),
  )
  const [unlink, confirm] = useState(false),
    [busy, setBusy] = useState(false)
  const separate = candidates.filter((c) => c.shared && roles[c.id] !== 'exclude')
  const count = (team: Side) => Object.values(roles).filter((x) => x === team).length
  const playing = count('company') + count('opposition')
  const valid =
    !!o.name.trim() &&
    playing > 0 &&
    (!separate.length || unlink) &&
    (!counted(o.rule) || (Number.isInteger(goal) && goal > 0 && goal <= 999))
  return (
    <div className="bc-paper bc-muster">
      <div className="bc-head">
        <Shield />
        <div>
          <h3>{fight ? 'Edit encounter' : 'New encounter'}</h3>
          <h2>{scene}</h2>
        </div>
      </div>
      <div className="bc-scroll bc-flow">
        <section>
          <label>
            Objective
            <input
              value={o.name}
              maxLength={80}
              placeholder="What must the Company achieve?"
              onChange={(e) => edit({ ...o, name: e.target.value })}
            />
          </label>
          <div className="bc-line">
            <label>
              Resolution
              <select
                value={o.rule}
                onChange={(e) => edit({ ...o, rule: e.target.value as Objective['rule'] })}
              >
                {Object.entries(criteria).map(([key, label]) => (
                  <option value={key} key={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {counted(o.rule) && (
              <label>
                {o.rule === 'rounds' ? 'Rounds' : 'Target'}
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={goal || ''}
                  onChange={(e) => setGoal(+e.target.value)}
                />
              </label>
            )}
          </div>
          <small>{explain[o.rule]}</small>
          <label>
            Conditions for success
            <input
              value={o.detail}
              maxLength={300}
              placeholder="Optional · visible to the table"
              onChange={(e) => edit({ ...o, detail: e.target.value })}
            />
          </label>
          {fight && (
            <small>
              Changing the resolution resets successes. Round targets count from round one.
            </small>
          )}
          {fight && counted(o.rule) && o.rule !== 'rounds' && o.rule === brief(fight).rule && (
            <label className="bc-check">
              <input type="checkbox" checked={reset} onChange={() => setReset(!reset)} />
              Reset progress ({fight.hits} successes)
            </label>
          )}
        </section>
        <section>
          <div className="bc-heading">
            <h3>
              <Users /> Participants
            </h3>
            <small>
              {count('company')} Company · {count('opposition')} opposition
            </small>
          </div>
          <small>
            Choose sides for visible tokens. Neutrals and reserves take no turns. Excluded tokens
            stay outside the encounter.
          </small>
          {candidates.map((c) => (
            <div key={c.id} className="bc-assignment">
              <img width="36" height="36" src={c.img} alt="" />
              <div>
                <b>{c.name}</b>
                <small>
                  {c.kind}
                  {c.shared ? ' · shared actor' : ''}
                </small>
              </div>
              <select
                aria-label={'Side for ' + c.name}
                value={roles[c.id]}
                onChange={(e) => assign({ ...roles, [c.id]: e.target.value as Candidate['side'] })}
              >
                {Object.entries(sides).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
                {!c.existing && <option value="exclude">Exclude</option>}
              </select>
            </div>
          ))}
          {!playing && (
            <p role="alert">
              Place an enlisted soldier or NPC on this scene and assign at least one active
              combatant.
            </p>
          )}
          {!!separate.length && (
            <label className="bc-check">
              <input type="checkbox" checked={unlink} onChange={() => confirm(!unlink)} />
              Unlink {separate.map((c) => c.name).join(', ')} from their shared actors. These tokens
              will keep their own wounds and sheet changes after combat.
            </label>
          )}
          {fight && (
            <small>
              Adding new tokens starts a new undo history. On replay, reinforcements return to
              reserve.
            </small>
          )}
        </section>
      </div>
      <div className="bc-tray bc-line">
        <button type="button" onClick={cancel} disabled={busy}>
          Cancel
        </button>
        <button
          className="bc-primary"
          type="button"
          disabled={busy || !valid}
          onClick={async () => {
            setBusy(true)
            try {
              await save({ objective: o, goal: counted(o.rule) ? goal : 4, roles, reset, unlink })
            } catch (e) {
              error(e)
            } finally {
              setBusy(false)
            }
          }}
        >
          <Swords />
          {fight ? 'Save encounter' : 'Start encounter'}
        </button>
      </div>
    </div>
  )
}

export function RulingForm({
  f,
  r,
  busy,
  submit,
}: {
  f: Fight
  r: Roster
  busy: boolean
  submit: (m: Ruling) => void
}) {
  const t = turn(f, r)
  const choices = t.reacting ? t.targets : t.pcs
  const [m, set] = useState<Ruling>({
    actor: '',
    target: '',
    action: 'hold',
    severity: 2,
    piercing: false,
  })
  const actor = choices.includes(m.actor) ? m.actor : choices[0]
  if (!actor) return null
  const opponents = [...t.company, ...t.foes].filter((k) => hostile(f, r, actor, k))
  const target = opponents.includes(m.target) ? m.target : opponents[0]
  const options = (ids: string[]) =>
    ids.map((k) => (
      <option key={k} value={k}>
        {r.names[k]}
      </option>
    ))
  const attacking = m.action === 'hit' || m.action === 'miss'
  const full = attacking && attacksFull(f, r, target)
  return (
    <details className="bc-ruling" open={!t.company.length || !t.foes.length || undefined}>
      <summary>Record a table ruling</summary>
      <small>
        Use for other pairings, including two NPCs. Resolve rolls and special costs at the table. A
        ruling spends the action.
      </small>
      <label>
        Acting combatant
        <select value={actor} onChange={(e) => set({ ...m, actor: e.target.value })}>
          {options(choices)}
        </select>
      </label>
      <label>
        Action resolved
        <select
          value={m.action}
          onChange={(e) => set({ ...m, action: e.target.value as Ruling['action'] })}
        >
          <option value="hold">Move, hold or other action</option>
          <option value="hit">Attack hit</option>
          <option value="miss">Attack missed</option>
          <option value="reload">Reload</option>
          <option value="retreat">Withdraw</option>
        </select>
      </label>
      {attacking && (
        <label>
          Target
          <select value={target ?? ''} onChange={(e) => set({ ...m, target: e.target.value })}>
            {options(opponents)}
          </select>
        </label>
      )}
      {full && <small>This soldier has faced all required attacks this round.</small>}
      {m.action === 'hit' && (
        <>
          <label>
            Damage before armour
            <select value={m.severity} onChange={(e) => set({ ...m, severity: +e.target.value })}>
              {damage.slice(1).map((d, i) => (
                <option value={i + 1} key={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className="bc-check">
            <input
              type="checkbox"
              checked={m.piercing}
              onChange={() => set({ ...m, piercing: !m.piercing, bypass: false })}
            />
            Piercing
          </label>
          <label className="bc-check">
            <input
              type="checkbox"
              checked={!!m.bypass}
              onChange={(e) => set({ ...m, bypass: e.target.checked, piercing: false })}
            />
            Ignore armour
          </label>
          {r.pc[target] &&
            !m.piercing &&
            !m.bypass &&
            wornArmour(r.pc[target])?.id === 'light-armour' && (
              <label className="bc-check">
                <input
                  type="checkbox"
                  checked={!!m.odd}
                  onChange={(e) => set({ ...m, odd: e.target.checked })}
                />
                Odd roll for light armour
              </label>
            )}
        </>
      )}
      <button
        type="button"
        disabled={busy || full || (attacking && !target)}
        onClick={() => submit({ ...m, actor, target })}
      >
        Record action
      </button>
    </details>
  )
}
