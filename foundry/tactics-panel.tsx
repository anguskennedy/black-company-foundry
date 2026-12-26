import { useState } from 'react'
import { modes } from './play'
import { trait } from './traits'
import { hostile, sides, side } from './objectives'
import { ambushing, captor, turn, type Fight, type Roster } from './skirmish'
import { tactics, tacticPlan, type Tactic } from './tactics'

type Props = {
  f: Fight
  r: Roster
  gm: boolean
  busy: boolean
  delegates?: Record<string, { id: string; name: string }[]>
  submit: (m: Tactic) => void
  release: (id: string) => void
}
export function TacticsPanel({ f, r, gm, busy, submit, release, delegates }: Props) {
  const { groups, fleeing, runners } = tactics(f, r)
  const [pick, set] = useState<Tactic>({
    kind: 'stealth',
    pc: '',
    edge: true,
    pay: false,
    adjust: 0,
  })
  const kind =
    (pick.kind === 'pursue' && fleeing.length) || !groups.length
      ? 'pursue'
      : pick.kind === 'alertness'
        ? 'alertness'
        : 'stealth'
  const chase = kind === 'pursue'
  const foe = chase ? (fleeing.find((k) => k === pick.foe) ?? fleeing[0]) : undefined
  const skill = kind === 'pursue' ? 'agility' : kind
  const rollers = foe
    ? runners.filter((k) => hostile(f, r, k, foe))
    : groups.sort((a, b) => r.pc[a].skills[skill].rating - r.pc[b].skills[skill].rating)
  const pc = rollers.find((k) => k === pick.pc) ?? rollers[0]
  const runner = !!(pc && chase && trait(r.pc[pc], 'Runner'))
  const m: Tactic = { ...pick, kind, pc, foe, runner: runner && pick.runner }
  const owners = delegates?.[pc] ?? []
  const [assignment, assign] = useState<{ pc: string; id: string }>()
  const player =
    assignment &&
    assignment.pc === pc &&
    (!assignment.id || owners.some((o) => o.id === assignment.id))
      ? assignment.id
      : (owners[0]?.id ?? '')
  const update = (p: Partial<Tactic>) => set({ ...m, ...p })
  const held = f.units.filter((u) => captor(f, r, u.id))
  let plan, problem
  if (gm && pc)
    try {
      plan = tacticPlan(f, r, m)
    } catch (e) {
      problem = (e as Error).message
    }
  const show = gm && !!pc
  if (!show && !held.length && !ambushing(f)) return null
  return (
    <div className="bc-war">
      {ambushing(f) && (
        <p>
          <b>{f.opening === 'company' ? 'Company' : 'Opposition'} ambush</b> · +1 damage, no
          replies.{' '}
          {turn(f, r).volley
            ? 'Resolve one defence for each surprised soldier.'
            : 'Only ambushers act this round.'}
        </p>
      )}
      {held.map((u) => (
        <div className="bc-line" key={u.id}>
          <b>
            {r.names[u.id]} restrained by {r.names[u.heldBy!]}
          </b>
          {gm && (
            <button type="button" disabled={busy} onClick={() => release(u.id)}>
              Release {r.names[u.id]}
            </button>
          )}
        </div>
      ))}
      {show && (
        <details>
          <summary>
            {groups.length ? 'Ambush · group test' : ''}
            {groups.length && fleeing.length ? ' / ' : ''}
            {fleeing.length ? 'Pursuit · catch a fleeing enemy' : ''}
          </summary>
          <div className="bc-line">
            <label>
              Combat option
              <select
                value={kind}
                onChange={(e) =>
                  update({ kind: e.target.value as Tactic['kind'], pc: '', runner: false })
                }
              >
                {!!groups.length && (
                  <>
                    <option value="stealth">Set an ambush · Stealth</option>
                    <option value="alertness">Detect an ambush · Alertness</option>
                  </>
                )}
                {!!fleeing.length && <option value="pursue">Pursue · Agility</option>}
              </select>
            </label>
            {chase && (
              <label>
                Fleeing enemy
                <select value={foe} onChange={(e) => update({ foe: e.target.value })}>
                  {fleeing.map((k) => (
                    <option key={k} value={k}>
                      {r.names[k]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Roller
              <select value={pc} onChange={(e) => update({ pc: e.target.value, runner: false })}>
                {rollers.map((k) => (
                  <option key={k} value={k}>
                    {r.names[k]} · {r.pc[k].skills[skill].rating}% · {sides[side(f, r, k)]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Who rolls
              <select value={player} onChange={(e) => assign({ pc, id: e.target.value })}>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
                <option value="">GM · solo or table ruling</option>
              </select>
            </label>
            <label>
              Circumstances
              <select value={m.adjust} onChange={(e) => update({ adjust: Number(e.target.value) })}>
                {[-2, -1, 0, 1, 2].map((n) => (
                  <option value={n} key={n}>
                    {n > 0 ? '+' + n + ' Edge' : n < 0 ? n + ' Snag' : 'Normal'}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <small>
            {chase
              ? 'One attempt per fleeing enemy. Success brings the target back into combat.'
              : kind === 'stealth'
                ? 'Success gives your side the opening. A critical success routs the enemy. On failure they are alerted, or ambush you on a critical failure.'
                : 'Success prevents the ambush, or turns it against the enemy on a critical success. Failure gives them the opening, or routs your side on a critical failure.'}
          </small>
          <div className="bc-line">
            {runner && (
              <label className="bc-check">
                <input
                  type="checkbox"
                  checked={!!m.runner}
                  onChange={() => update({ runner: !m.runner })}
                />
                Runner · risk 1 stress for Strength
              </label>
            )}
            {!player &&
              plan &&
              plan.net > 0 &&
              plan.net < 3 &&
              !plan.fixed &&
              r.pc[pc].stress < 4 && (
                <label className="bc-check">
                  <input
                    type="checkbox"
                    checked={m.edge}
                    onChange={() => update({ edge: !m.edge })}
                  />
                  Risk 1 stress for Edge
                </label>
              )}
            {!player &&
              plan &&
              plan.net < 0 &&
              plan.net > -3 &&
              !plan.fixed &&
              r.pc[pc].stress < 2 && (
                <label className="bc-check">
                  <input type="checkbox" checked={m.pay} onChange={() => update({ pay: !m.pay })} />
                  Take 1 stress to cancel Snag
                </label>
              )}
          </div>
          {plan && (
            <>
              <small>{plan.notes.join(' · ')}</small>
              <button
                type="button"
                className="bc-primary"
                disabled={busy}
                onClick={() => {
                  submit({ ...m, player })
                  update({ adjust: 0 })
                }}
              >
                {player ? 'Request' : 'Roll'} {plan.test.skill} · {plan.test.rating}% ·{' '}
                {player ? 'Player chooses stress' : modes[plan.mode]}
              </button>
            </>
          )}
          {problem && <p>{problem}</p>}
        </details>
      )}
    </div>
  )
}
