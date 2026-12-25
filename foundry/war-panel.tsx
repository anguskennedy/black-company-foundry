import { useState } from 'react'
import { damage } from './play'
import { type Fight, type Roster, turn, unit } from './skirmish'
import { profiles, type Profile } from './enemies'
import {
  war,
  battleOdds,
  captureDue,
  capturePlan,
  impactTargets,
  impactPlan,
  sizes,
  pressure,
  barriers,
  tools,
  needs,
  engines,
  materials,
  type SiegeOrder,
  type WarOrder,
} from './war'
import { spells } from '../src/rules/spells'
import { brief } from './objectives'
export type Order = WarOrder | SiegeOrder
type Props = { f: Fight; r: Roster; gm: boolean; busy: boolean; submit: (o: Order) => void }
export function WarPanel({ f, r, gm, busy, submit }: Props) {
  const w = f.war ?? war(),
    t = turn(f, r),
    done = w.resolved === f.round
  const [training, train] = useState(w.training),
    [support, supply] = useState(w.support),
    [many, setMany] = useState(w.outnumbered)
  const [profile, setProfile] = useState<Profile>('regular'),
    [risk, riskEdge] = useState(false),
    [note, describe] = useState(''),
    [tough, toggle] = useState(false)
  const { hit, miss, net, finalNet, remaining, squad } = battleOdds({ ...f, war: w }, r)
  const [risks, setRisks] = useState<Record<string, boolean>>({})
  const [siege, edit] = useState<SiegeOrder>({
    kind: 'build',
    name: '',
    material: 1,
    barrier: 0,
    tool: 0,
    engine: 0,
    id: Object.keys(r.pc)[0] ?? '',
    crew: 'soldier',
    size: 0,
    risk: false,
  })
  const b = f.site
  const [exposed, expose] = useState('')
  const targets = impactTargets(f, r)
  const target = targets.includes(exposed) ? exposed : ''
  const impact = target ? impactPlan(r, target, siege.size) : null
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
  const siteChoice = (
    label: string,
    list: string[],
    key: 'tool' | 'barrier' | 'engine' | 'material' | 'size',
  ) => select(label, list, siege[key], (n) => edit({ ...siege, [key]: n }))
  const order = (kind: SiegeOrder['kind']) => submit({ ...siege, risk, kind })
  const mod = (n: number) => (n === 0 ? 'Normal' : n > 0 ? 'Edge' : 'Snag')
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
                    : mod(net))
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
              <p>
                Round {f.round} · {hit} successful attackers / {miss} failed ·{' '}
                {w.caster ? r.names[w.caster] + ' · ' + w.contribution : 'Company Luck'} ·{' '}
                {mod(net)}
              </p>
              {squad.map((k) => (
                <div className="bc-row" key={k}>
                  <b>
                    {r.names[k]} {r.pc[k].battleEdge ? ' · Edge' : ''}
                  </b>
                  <span>
                    {unit(f, k).attackResult || '—'} · {unit(f, k).attacksFaced ?? 0} /{' '}
                    {w.outnumbered ? 2 : 1} attacks faced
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
                            disabled={busy}
                            onClick={() => submit({ kind: 'assault', profile, id: k, risk, dodge })}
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
                      .filter((k) => r.npc[k].magnitude && unit(f, k).side !== 'company')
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
                  {!t.result &&
                    !w.caster &&
                    !t.reacting &&
                    t.pcs.some((k) => r.pc[k].prepared.length) && (
                      <>
                        <input
                          type="text"
                          placeholder="How does the prepared spell help?"
                          value={note}
                          onChange={(e) => describe(e.target.value)}
                        />
                        <div className="bc-line">
                          {t.pcs
                            .filter((k) => squad.includes(k))
                            .flatMap((k) =>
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
                                  1 stress
                                </button>
                              )),
                            )}
                        </div>
                      </>
                    )}
                  {!t.result && (
                    <div className="bc-line">
                      <label>
                        Extra attacks from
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
                      (!t.result &&
                        (!!remaining.length || !['Round over', 'Enemies'].includes(t.phase)))
                    }
                    onClick={() => submit({ kind: 'roll', captureRisk: risks })}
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
      {(gm || b) && (
        <details>
          <summary>
            Structures & siege{' '}
            {b
              ? ' · ' +
                b.name +
                ' · ' +
                (b.destroyed ? 'Destroyed' : b.weak ? 'Weakened' : 'Standing')
              : ''}
          </summary>
          {gm && (
            <>
              <div className="bc-line">
                <label>
                  Position
                  <input
                    type="text"
                    value={siege.name}
                    onChange={(e) => edit({ ...siege, name: e.target.value })}
                  />
                </label>
                {siteChoice('Construction', materials, 'material')}
                {siteChoice('Barrier', barriers, 'barrier')}
                <button
                  type="button"
                  disabled={busy || !siege.name.trim()}
                  onClick={() => order('build')}
                >
                  {b ? 'Replace position' : 'Set position'}
                </button>
              </div>
              {b && (
                <>
                  <div className="bc-line">
                    <label>
                      Soldier
                      <select
                        value={siege.id}
                        onChange={(e) => edit({ ...siege, id: e.target.value })}
                      >
                        {Object.keys(r.pc).map((k) => (
                          <option key={k} value={k}>
                            {r.names[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {siteChoice(barriers[b.barrier], tools, 'tool')}
                    <button
                      type="button"
                      disabled={busy || b.breached || needs[b.barrier][siege.tool] < 0}
                      onClick={() => order('break')}
                    >
                      {b.breached
                        ? 'Breached'
                        : needs[b.barrier][siege.tool] < 0
                          ? 'Impossible'
                          : 'Break · ' + b.successes + ' / ' + needs[b.barrier][siege.tool]}
                    </button>
                  </div>
                  <div className="bc-line">
                    {siteChoice(materials[b.material] + ' · day ' + b.day, engines, 'engine')}
                    <label>
                      Captain
                      <select
                        value={siege.crew}
                        onChange={(e) => edit({ ...siege, crew: e.target.value })}
                      >
                        <option value="soldier">Lower of Command & Craft</option>
                        <option value="ally">Ally · Luck</option>
                        <option value="enemy">Enemy · reverse Luck</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      disabled={busy || b.destroyed}
                      onClick={() => order(b.broken ? 'repair' : 'fire')}
                    >
                      {b.broken ? 'Replace broken engine' : 'Resolve full day'}
                    </button>
                  </div>
                  <div className="bc-line">
                    <label>
                      Exposed participant
                      <select
                        value={target}
                        onChange={(e) => {
                          expose(e.target.value)
                          edit({ ...siege, size: 0, avoidance: 'luck' })
                        }}
                      >
                        <option value="">Choose who is in the way</option>
                        {targets.map((k) => (
                          <option value={k} key={k}>
                            {r.names[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {impact?.custom && siteChoice('Target size', sizes, 'size')}
                    {impact && (
                      <>
                        <strong>
                          {r.names[target]} · {sizes[impact.size]} · {damage[impact.next]} on impact
                        </strong>
                        {impact.canAvoid && r.npc[target] && (
                          <label>
                            NPC avoidance
                            <select
                              value={siege.avoidance ?? 'luck'}
                              onChange={(e) =>
                                edit({
                                  ...siege,
                                  avoidance: e.target.value as SiegeOrder['avoidance'],
                                })
                              }
                            >
                              <option value="luck">Roll Luck · 50%</option>
                              <option value="escaped">GM · Avoided</option>
                              <option value="hit">GM · Hit</option>
                            </select>
                          </label>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            submit({ ...siege, kind: 'avoid', id: target, risk, size: impact.size })
                          }
                        >
                          {!impact.canAvoid
                            ? 'Apply impact'
                            : r.pc[target]
                              ? 'Avoid impact · Agility'
                              : 'Resolve NPC impact'}
                        </button>
                      </>
                    )}
                    <label className="bc-check">
                      <input type="checkbox" checked={risk} onChange={() => riskEdge(!risk)} />
                      Risk stress for soldier’s siege Edge
                    </label>
                  </div>
                </>
              )}
            </>
          )}
        </details>
      )}
    </div>
  )
}
