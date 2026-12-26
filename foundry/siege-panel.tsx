import { useState } from 'react'
import { able, damage } from './play'
import { heldFast } from './arcana'
import { side } from './objectives'
import { unit, type Fight, type Roster } from './skirmish'
import {
  alternatives,
  artillery,
  barriers,
  captainSkill,
  carriedTool,
  defaultEngine,
  engines,
  impacts,
  impactTargets,
  impactPlan,
  materials,
  needs,
  siegeEngine,
  sizes,
  tools,
  type SiegeOrder,
} from './war'

type Props = {
  playerControls: React.ReactNode
  f: Fight
  r: Roster
  gm: boolean
  busy: boolean
  submit: (o: SiegeOrder) => void
}
export function SiegePanel({ f, r, gm, busy, submit, playerControls }: Props) {
  const b = f.site
  const [m, set] = useState<SiegeOrder>({
    kind: 'build',
    name: '',
    material: 1,
    barrier: 0,
    tool: 0,
    engine: 0,
    engineName: defaultEngine,
    id: Object.keys(r.pc)[0] ?? '',
    crew: 'soldier',
    size: 0,
    risk: false,
    source: 0,
  })
  const [exposed, expose] = useState('')
  const [section, tab] = useState('Barrier')
  // A confirmation applies to the exact order reviewed. Never carry it into the next day.
  const [confirmed, confirm] = useState(-1)
  const checked = confirmed === f.revision
  const edit = (patch: Partial<SiegeOrder>) => {
    set({ ...m, ...patch })
    if (
      Object.keys(patch).some((k) =>
        ['engine', 'engineName', 'id', 'day', 'crew', 'advance', 'source', 'result'].includes(k),
      )
    )
      confirm(-1)
  }
  const order = (kind: SiegeOrder['kind'], patch: Partial<SiegeOrder> = {}) => {
    submit({ ...m, kind, ...patch })
    edit({
      name: '',
      keep: undefined,
      advance: [],
      day: undefined,
      supplied: false,
      result: undefined,
    })
  }
  if (!gm && !b) return null
  const select = (
    label: string,
    list: string[],
    key: 'material' | 'barrier' | 'tool' | 'engine' | 'size' | 'source',
  ) => (
    <label className={key === 'engine' ? 'bc-engine' : ''}>
      {label}
      <select
        value={m[key]}
        onChange={(e) =>
          edit({
            [key]: +e.target.value,
            ...(key === 'tool' ? { supplied: false, keep: undefined } : {}),
            ...(key === 'source' ? { result: undefined } : {}),
          })
        }
      >
        {list.map((x, i) => (
          <option key={x} value={i}>
            {x}
          </option>
        ))}
      </select>
    </label>
  )
  const soldier = r.pc[m.id]
  const ready = soldier && able(soldier) && !heldFast(soldier)
  const pickSoldier = (
    <label>
      Soldier
      <select value={m.id} onChange={(e) => edit({ id: e.target.value, supplied: false })}>
        {Object.keys(r.pc).map((k) => (
          <option key={k} value={k}>
            {r.names[k]}
          </option>
        ))}
      </select>
    </label>
  )
  const carried = soldier && carriedTool(soldier, m.tool, unit(f, m.id))
  const required = b ? needs[b.barrier][m.tool] : 0
  const changing = !!b && required > 0 && b.successes > 0 && b.lastTool !== m.tool
  const unavailable = !!m.tool && !carried
  const named = !!m.engineName?.trim()
  const engine = b && named ? siegeEngine(b, m.engineName) : undefined
  const day = m.day ?? (b?.day ?? 0) + 1
  const worked = !!engine && engine.day >= day
  const advance = m.advance ?? []
  const targets = impactTargets(f, r)
  const target = targets.includes(exposed) ? exposed : ''
  const plan = target ? impactPlan(r, target, m.size) : null
  const source = m.source ?? 0
  const level = source === 1 ? 2 : 3
  const status = (x: { weak: boolean; destroyed: boolean }) =>
    x.destroyed ? 'Destroyed' : x.weak ? 'Weakened' : 'Standing'
  return (
    <details>
      <summary>Structures &amp; siege{b && ' · ' + b.name + ' · ' + status(b)}</summary>
      {b && (
        <>
          <p>
            {materials[b.material]} · {impacts[b.material + 1]} to weaken ·{' '}
            {b.material === 3
              ? 'No known engine can destroy it'
              : impacts[b.material + 2] + ' to destroy'}
            {b.weak && !b.destroyed ? ' · +1 step to further impact' : ''}
          </p>
          <small>
            {barriers[b.barrier]} · {b.breached ? 'Breached' : b.successes + ' successes'} · Siege
            day {b.day}
          </small>
          {!!b.others?.length && (
            <div className="bc-line">
              {b.others.map((x) =>
                gm ? (
                  <button
                    key={x.name}
                    type="button"
                    disabled={busy}
                    onClick={() => order('select', { name: x.name })}
                  >
                    {x.name} · {status(x)}
                  </button>
                ) : (
                  <small key={x.name}>
                    {x.name} · {status(x)}
                  </small>
                ),
              )}
            </div>
          )}
        </>
      )}
      {gm && (
        <>
          <div className="bc-line">
            <label>
              Position
              <input
                type="text"
                maxLength={80}
                value={m.name}
                onChange={(e) => edit({ name: e.target.value })}
              />
            </label>
            {select('Construction', materials, 'material')}
            {select('Barrier', barriers, 'barrier')}
            <button type="button" disabled={busy || !m.name.trim()} onClick={() => order('build')}>
              {b ? 'Add section' : 'Set position'}
            </button>
          </div>
          {b && (
            <>
              {playerControls}
              <div className="bc-line">
                {['Barrier', 'Siege engine', 'Undermining & sorcery'].map((x) => (
                  <button
                    key={x}
                    type="button"
                    aria-pressed={section === x}
                    className={section === x ? 'bc-primary' : ''}
                    onClick={() => {
                      tab(x)
                      confirm(-1)
                    }}
                  >
                    {x}
                  </button>
                ))}
              </div>
              {section === 'Barrier' && (
                <>
                  <div className="bc-line">
                    {pickSoldier}
                    {select(barriers[b.barrier], tools, 'tool')}
                    {changing && (
                      <label>
                        Keep prior successes
                        <select
                          value={m.keep ?? ''}
                          onChange={(e) =>
                            edit({ keep: e.target.value === '' ? undefined : +e.target.value })
                          }
                        >
                          <option value="">GM review</option>
                          {Array.from({ length: b.successes + 1 }, (_, i) => (
                            <option key={i}>{i}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    {required > 0 && (
                      <label>
                        Critical success
                        <select
                          value={m.quick ? 'time' : 'progress'}
                          onChange={(e) => edit({ quick: e.target.value === 'time' })}
                        >
                          <option value="progress">Double progress</option>
                          <option value="time">Half the time</option>
                        </select>
                      </label>
                    )}
                    <button
                      type="button"
                      disabled={
                        busy ||
                        !ready ||
                        b.breached ||
                        required < 0 ||
                        (unavailable && !m.supplied) ||
                        (changing && m.keep === undefined)
                      }
                      onClick={() => order('break')}
                    >
                      {b.breached
                        ? 'Breached'
                        : required < 0
                          ? 'Impossible'
                          : required === 0
                            ? 'Open · no test'
                            : 'Break · ' +
                              (changing ? (m.keep ?? '–') : b.successes) +
                              ' / ' +
                              required}
                    </button>
                  </div>
                  {required >= 0 &&
                    !b.breached &&
                    (unavailable ? (
                      <label className="bc-check">
                        <input
                          type="checkbox"
                          checked={!!m.supplied}
                          onChange={(e) => edit({ supplied: e.target.checked })}
                        />
                        GM confirms {tools[m.tool].toLowerCase()} supplied separately
                      </label>
                    ) : (
                      carried && (
                        <small>
                          Carried · {carried.name} × {carried.quantity}
                        </small>
                      )
                    ))}
                </>
              )}
              {section === 'Siege engine' && (
                <>
                  <div className="bc-line">
                    <label>
                      Engine name
                      <input
                        type="text"
                        list="bc-engines"
                        maxLength={60}
                        value={m.engineName}
                        onChange={(e) => edit({ engineName: e.target.value })}
                      />
                    </label>
                    <datalist id="bc-engines">
                      {artillery(b).map((x) => (
                        <option key={x.name} value={x.name} />
                      ))}
                    </datalist>
                    {select('Engine type', engines, 'engine')}
                    <label>
                      Siege day
                      <select
                        value={day}
                        onChange={(e) => edit({ day: +e.target.value, advance: [] })}
                      >
                        {!!b.day && <option value={b.day}>{b.day} · Current</option>}
                        <option value={b.day + 1}>{b.day + 1} · Next</option>
                      </select>
                    </label>
                  </div>
                  {engine?.broken ? (
                    <button type="button" disabled={busy} onClick={() => order('repair')}>
                      Confirm working replacement for {engine.name}
                    </button>
                  ) : (
                    <>
                      <div className="bc-line">
                        <label className="bc-roller">
                          Captain
                          <select value={m.crew} onChange={(e) => edit({ crew: e.target.value })}>
                            <option value="soldier">Lower of Command &amp; Craft</option>
                            <option value="ally">Ally · Luck</option>
                            <option value="enemy">Enemy · reverse Luck</option>
                          </select>
                        </label>
                        {m.crew === 'soldier' && (
                          <>
                            {pickSoldier}
                            {soldier && (
                              <strong>
                                {captainSkill(soldier) === 'craft' ? 'Craft' : 'Command'} ·{' '}
                                {soldier.skills[captainSkill(soldier)].rating}%
                              </strong>
                            )}
                          </>
                        )}
                      </div>
                      <small>
                        Success · {impacts[m.engine + 1]} · Critical · {impacts[m.engine + 2]} ·
                        Critical failure breaks the engine
                      </small>
                      {worked ? (
                        <p>
                          {engine.name} has already tested on day {day}.
                        </p>
                      ) : (
                        <>
                          <small>
                            Also advance one day in Care for the soldiers you select. Leave blank if
                            already recorded.
                          </small>
                          <div className="bc-line">
                            {Object.keys(r.pc)
                              .filter((k) => r.pc[k].damage < 4)
                              .map((k) => {
                                const done = day === b.day && b.advanced?.includes(k)
                                return (
                                  <label key={k} className="bc-check">
                                    <input
                                      type="checkbox"
                                      disabled={done}
                                      checked={done || advance.includes(k)}
                                      onChange={(e) =>
                                        edit({
                                          advance: e.target.checked
                                            ? [...advance, k]
                                            : advance.filter((x) => x !== k),
                                        })
                                      }
                                    />
                                    {r.names[k]} · day {r.pc[k].days}
                                    {done ? ' recorded' : ''}
                                  </label>
                                )
                              })}
                          </div>
                          <div className="bc-line">
                            <label className="bc-check">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => confirm(e.target.checked ? f.revision : -1)}
                              />
                              Team worked a full day with this engine
                            </label>
                            <button
                              type="button"
                              disabled={
                                busy ||
                                !checked ||
                                !named ||
                                b.destroyed ||
                                (m.crew === 'soldier' && !ready)
                              }
                              onClick={() => order('fire', { day, fullDay: checked })}
                            >
                              Resolve full day
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </>
              )}
              {section === 'Undermining & sorcery' && (
                <>
                  <small>
                    Record the agreed outcome once. Blast cast against this position already applies
                    its own impact.
                  </small>
                  <div className="bc-line">
                    {select('Source', alternatives, 'source')}
                    <label>
                      Table result
                      <select
                        value={m.result ?? ''}
                        onChange={(e) => edit({ result: e.target.value as SiegeOrder['result'] })}
                      >
                        <option value="">Choose result</option>
                        <option value="none">No impact</option>
                        <option value="success">Success · {impacts[level]}</option>
                        <option value="critical">Critical · {impacts[level + 1]}</option>
                      </select>
                    </label>
                    {source === 0 && (
                      <label className="bc-check">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => confirm(e.target.checked ? f.revision : -1)}
                        />
                        Full week completed
                      </label>
                    )}
                    <button
                      type="button"
                      disabled={busy || b.destroyed || !m.result || (!source && !checked)}
                      onClick={() => order('impact', { week: checked })}
                    >
                      Record impact
                    </button>
                  </div>
                </>
              )}
              <div className="bc-line bc-siege-action">
                <label>
                  Exposed participant
                  <select
                    value={target}
                    onChange={(e) => {
                      expose(e.target.value)
                      edit({ size: 0, avoidance: 'luck' })
                    }}
                  >
                    <option value="">Choose who is in the way</option>
                    {targets.map((k) => (
                      <option key={k} value={k}>
                        {r.names[k]}
                      </option>
                    ))}
                  </select>
                </label>
                {plan?.custom && select('Target size', sizes, 'size')}
                {plan && (
                  <>
                    <strong>
                      {r.names[target]} · {sizes[plan.size]} · {damage[plan.next]} on impact
                    </strong>
                    {plan.injuryBlocksDodge && <small>Injury prevents dodging.</small>}
                    {plan.canAvoid && r.npc[target] && (
                      <label>
                        NPC avoidance
                        <select
                          value={m.avoidance ?? 'luck'}
                          onChange={(e) =>
                            edit({ avoidance: e.target.value as SiegeOrder['avoidance'] })
                          }
                        >
                          {side(f, r, target) === 'neutral' ? (
                            <option value="luck" disabled>
                              Choose a GM ruling
                            </option>
                          ) : (
                            <option value="luck">
                              {side(f, r, target) === 'opposition'
                                ? 'Enemy · reverse Luck'
                                : 'Ally · Luck'}
                            </option>
                          )}
                          <option value="escaped">GM · Avoided</option>
                          <option value="hit">GM · Hit</option>
                        </select>
                      </label>
                    )}
                    <button
                      type="button"
                      disabled={
                        busy ||
                        (plan.canAvoid &&
                          !!r.npc[target] &&
                          side(f, r, target) === 'neutral' &&
                          !['hit', 'escaped'].includes(m.avoidance ?? 'luck'))
                      }
                      onClick={() => order('avoid', { id: target, size: plan.size })}
                    >
                      {!plan.canAvoid
                        ? 'Apply impact'
                        : r.pc[target]
                          ? 'Avoid impact · Agility'
                          : 'Resolve NPC impact'}
                    </button>
                  </>
                )}
              </div>
              <div className="bc-line">
                <label className="bc-check">
                  <input
                    type="checkbox"
                    checked={m.risk}
                    onChange={(e) => edit({ risk: e.target.checked })}
                  />
                  Risk stress for a siege Edge
                </label>
                <label className="bc-check">
                  <input
                    type="checkbox"
                    checked={!!m.pay}
                    onChange={(e) => edit({ pay: e.target.checked })}
                  />
                  Take stress to cancel a Snag if allowed
                </label>
              </div>
            </>
          )}
        </>
      )}
    </details>
  )
}
