import { useState } from 'react'
import { SiegePanel } from './siege-panel'
import { heldFast } from './arcana'
import { noDodge, type Fight, type Roster, turn, unit } from './skirmish'
import { profiles, type Profile } from './enemies'
import {
  war,
  battleOdds,
  battleCasters,
  enemyBattleCaster,
  captureDue,
  capturePlan,
  pressure,
  type SiegeOrder,
  type WarOrder,
  type Tally,
} from './war'
import { spells } from '../src/rules/spells'
import { brief } from './objectives'
export type Order = (WarOrder | SiegeOrder) & {
  rollers?: Record<string, string>
  affected?: string
}
const mod = (n: number) => (n === 0 ? 'Normal' : n > 0 ? 'Edge' : 'Snag')
type Props = {
  delegates?: Record<string, { id: string; name: string }[]>
  f: Fight
  r: Roster
  gm: boolean
  busy: boolean
  submit: (o: Order) => void
}
export function WarPanel({ f, r, gm, busy, submit: send, delegates }: Props) {
  const [assign, setAssign] = useState<Record<string, string>>({})
  const [shared, setShared] = useState('')
  const pcs = Object.keys(r.pc)
  const owners = pcs.filter((k) => delegates?.[k]?.length)
  const rollers = Object.fromEntries(
    owners.map((k) => {
      const list = delegates![k]
      return [k, list.find((x) => x.id === assign[k])?.id ?? list[0].id]
    }),
  )
  const pool = owners.length ? owners : pcs
  const affected = pool.includes(shared) ? shared : pool.length === 1 ? pool[0] : ''
  const submit = (o: Order) =>
    send({ ...o, affected, rollers: owners.length ? rollers : undefined })
  const playerControls = gm && pcs.length > 0 && (
    <div className="bc-line">
      <label className="bc-roller">
        Company & NPC dice
        <select value={affected} onChange={(e) => setShared(e.target.value)}>
          {pool.length > 1 && <option value="">Choose most affected soldier</option>}
          {pool.map((k) => (
            <option key={k} value={k}>
              {r.names[k]}
              {rollers[k] ? ' · ' + delegates![k].find((x) => x.id === rollers[k])!.name : ''}
            </option>
          ))}
        </select>
      </label>
      {owners
        .filter((k) => delegates![k].length > 1)
        .map((k) => (
          <label key={k}>
            {r.names[k]}’s player
            <select
              value={rollers[k]}
              onChange={(e) => setAssign({ ...assign, [k]: e.target.value })}
            >
              {delegates![k].map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        ))}
      <small>
        {owners.length
          ? 'Personal tests go to each soldier’s player.'
          : 'No player owners · local table dice'}
      </small>
    </div>
  )
  const w = f.war ?? war(),
    t = turn(f, r),
    done = w.resolved === f.round
  const [training, train] = useState(w.training),
    [support, supply] = useState(w.support),
    [many, setMany] = useState(w.outnumbered)
  const [profile, setProfile] = useState<Profile>('regular'),
    [risk, riskEdge] = useState(false),
    [pay, setPay] = useState(false),
    [note, describe] = useState(''),
    [tough, toggle] = useState(false)
  const [review, setReview] = useState<{ round: number; tally: Tally }>({
    round: f.round,
    tally: {},
  })
  const tally = review.round === f.round ? review.tally : {}
  const { hit, miss, net, finalNet, remaining, squad, mixed, pending } = battleOdds(
    { ...f, war: w },
    r,
    tally,
  )
  const forecast = pending.length ? 'Review mixed attacks' : mod(net)
  const casters = battleCasters(f, r, t)
  const [risks, setRisks] = useState<Record<string, boolean>>({})
  const select = (label: string, list: string[], v: number, on: (n: number) => void) => (
    <label>
      {label}
      <select value={v} onChange={(e) => on(+e.target.value)}>
        {list.map((x, i) => (
          <option key={x} value={i}>
            {x}
          </option>
        ))}
      </select>
    </label>
  )

  const factors = ['Opposition', 'Even', 'Company']
  const finalReady =
    t.result &&
    (done || (brief(f).rule === 'rounds' && w.resolved === f.round - 1 && f.round > f.goal))
  return (
    <div className="bc-war">
      {(gm || f.war) && (
        <details>
          <summary>
            Major battle{' '}
            {f.war
              ? ' · ' +
                w.wins +
                ' won / ' +
                w.losses +
                ' lost · ' +
                (w.final
                  ? w.final.won
                    ? 'Company victory'
                    : 'Company defeat'
                  : done
                    ? 'Round resolved'
                    : forecast)
              : ''}
          </summary>
          {gm && !done && !w.final && (
            <div className="bc-line">
              {select('Training & preparation', factors, training + 1, (n) => train(n - 1))}
              {select('Dangerous sorcery', factors, support + 1, (n) => supply(n - 1))}
              <label className="bc-check">
                <input type="checkbox" checked={many} onChange={() => setMany(!many)} />
                Severely outnumbered
              </label>
              <button
                type="button"
                disabled={busy || !squad.length}
                onClick={() => submit({ kind: 'configure', training, support, outnumbered: many })}
              >
                {f.war ? 'Apply conditions' : 'Start major battle'}
              </button>
            </div>
          )}
          {!f.war && (
            <small>
              Enable before the first action. Use an attack or progress objective to keep fighting
              beyond the visible opposition.
            </small>
          )}
          {f.war && (
            <>
              {playerControls}
              <p>
                Round {f.round} · {hit} succeeded / {miss} failed ·{' '}
                {w.caster ? r.names[w.caster] + ' · ' + w.contribution : 'Company Luck'} ·{' '}
                {forecast}
              </p>
              {mixed.map((k) => (
                <div key={k} className="bc-line">
                  {gm && !done ? (
                    <label>
                      Count {r.names[k]}’s hits and misses
                      <select
                        value={tally[k] ?? ''}
                        onChange={(e) =>
                          setReview({
                            round: f.round,
                            tally: { ...tally, [k]: e.target.value as Tally[string] },
                          })
                        }
                      >
                        <option value="">GM review required</option>
                        <option value="hit">As a success</option>
                        <option value="miss">As a failure</option>
                        <option value="both">In both groups</option>
                      </select>
                    </label>
                  ) : (
                    <small>
                      {r.names[k]} · Mixed attacks · {unit(f, k).tally ?? 'Awaiting GM review'}
                    </small>
                  )}
                </div>
              ))}
              {squad.map((k) => (
                <div className="bc-row" key={k}>
                  <b>
                    {r.names[k]} {r.pc[k].battleEdge ? ' · Edge' : ''}
                  </b>
                  <span>
                    {unit(f, k).attackResult || '—'} · {unit(f, k).attacksFaced ?? 0} /{' '}
                    {w.outnumbered ? 2 : 1} faced
                  </span>
                  {gm &&
                    !done &&
                    !t.result &&
                    !!pressure(f, r, k) &&
                    ['Enemies', 'Round over'].includes(t.phase) && (
                      <div className="bc-line">
                        {[true, false].map((dodge) => (
                          <button
                            type="button"
                            key={String(dodge)}
                            disabled={busy || (dodge && (heldFast(r.pc[k]) || noDodge(r.pc[k])))}
                            onClick={() =>
                              submit({ kind: 'assault', profile, id: k, risk, dodge, pay })
                            }
                          >
                            {dodge ? 'Defend' : 'Take hit'}
                          </button>
                        ))}
                      </div>
                    )}
                </div>
              ))}
              {gm && !done && !w.final && !finalReady && (
                <>
                  {t.reacting &&
                    t.targets
                      .filter((k) => enemyBattleCaster(f, r, k))
                      .flatMap((k) =>
                        r.npc[k].slots?.slice(0, 2 + r.npc[k].magnitude!).map(
                          (spell, slot) =>
                            spell &&
                            !r.npc[k].usedSlots?.includes(slot) && (
                              <button
                                key={k + slot}
                                type="button"
                                disabled={busy}
                                onClick={() => submit({ kind: 'opposition', id: k, slot })}
                              >
                                {r.names[k]} · {spell} · −{r.npc[k].magnitude} successes
                              </button>
                            ),
                        ),
                      )}
                  {casters.length > 0 && (
                    <>
                      <input
                        type="text"
                        placeholder="How does the prepared spell help?"
                        value={note}
                        onChange={(e) => describe(e.target.value)}
                      />
                      <div className="bc-line">
                        {casters.flatMap((k) =>
                          r.pc[k].prepared.map((sp) => (
                            <button
                              type="button"
                              key={k + sp.id}
                              disabled={busy || !note.trim()}
                              onClick={() =>
                                submit({ kind: 'back', id: k, spell: sp.id, description: note })
                              }
                            >
                              {r.names[k]} · commit {spells.find((a) => a.id === sp.id)?.name} ·
                              Spend preparation · +1 stress
                              {r.pc[k].stress === 1 && r.pc[k].resilience >= r.pc[k].magnitude
                                ? ' · Distraught'
                                : ''}
                            </button>
                          )),
                        )}
                      </div>
                    </>
                  )}
                  {!t.result && remaining.length > 0 && (
                    <div className="bc-line">
                      <label>
                        Army attacks from
                        <select
                          value={profile}
                          onChange={(e) => setProfile(e.target.value as Profile)}
                        >
                          {Object.entries(profiles).map(([id, x]) => (
                            <option key={id} value={id}>
                              {x.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="bc-check">
                        <input type="checkbox" checked={risk} onChange={() => riskEdge(!risk)} />
                        Risk stress for defence Edge
                      </label>
                      <label className="bc-check">
                        <input type="checkbox" checked={pay} onChange={() => setPay(!pay)} />
                        Take stress to cancel a defence Snag if allowed
                      </label>
                    </div>
                  )}
                  {squad
                    .filter((k) => captureDue(w, r.pc[k], k))
                    .map((k) => {
                      const personal = capturePlan(r.pc[k], false)
                      return (
                        <label key={k} className="bc-check">
                          <input
                            type="checkbox"
                            checked={r.pc[k].stress < 4 && (risks[k] ?? true)}
                            disabled={busy || r.pc[k].stress >= 4}
                            onChange={(e) => setRisks({ ...risks, [k]: e.target.checked })}
                          />
                          {r.names[k]} · Capture ·{' '}
                          {r.pc[k].stress >= 4
                            ? 'Cannot risk stress'
                            : 'Risk 1 stress for ' +
                              (personal.plus.join(' + ') || 'an Edge if the Company wins')}
                        </label>
                      )
                    })}
                  <small>
                    Use normal attacks first. Fill missing attacks from the front ranks. Resolving
                    the round passes any remaining NPC actions.
                  </small>
                  <button
                    type="button"
                    className="bc-primary"
                    disabled={
                      busy ||
                      !!pending.length ||
                      (!t.result &&
                        (!!remaining.length || !['Round over', 'Enemies'].includes(t.phase)))
                    }
                    onClick={() => submit({ kind: 'roll', captureRisk: risks, tally })}
                  >
                    Resolve Company round
                  </button>
                </>
              )}
              {w.captures.map((x) => (
                <small key={x.id}>
                  {r.names[x.id]} · {x.escaped ? 'Escaped capture' : 'Captured'}
                </small>
              ))}
              {gm && finalReady && !w.final && (
                <button
                  type="button"
                  className="bc-primary"
                  disabled={busy}
                  onClick={() => submit({ kind: 'final' })}
                >
                  Final Company Luck · {mod(finalNet)}
                </button>
              )}
              {w.final && (
                <>
                  <p>
                    Soldiers · {t.result} · Company · {w.final.won ? 'Victory' : 'Defeat'} (
                    {w.final.die}) · {w.final.rate}% slain and {w.final.rate}% wounded.{' '}
                    {w.final.reason}
                  </p>
                  {gm && (
                    <div className="bc-line">
                      <label className="bc-check">
                        <input type="checkbox" checked={tough} onChange={() => toggle(!tough)} />
                        Veteran or HQ · even only
                      </label>
                      {Object.keys(r.npc)
                        .filter((k) => !w.lossesNpc.includes(k))
                        .map((id) => (
                          <button
                            type="button"
                            key={id}
                            disabled={busy}
                            onClick={() => submit({ kind: 'casualty', id, tough })}
                          >
                            Check {r.names[id]}
                          </button>
                        ))}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </details>
      )}
      <SiegePanel {...{ f, r, gm, busy, submit, playerControls }} />
    </div>
  )
}
