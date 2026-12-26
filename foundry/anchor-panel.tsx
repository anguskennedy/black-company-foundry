import { useState } from 'react'
import {
  increases,
  anchorHelpers,
  canContribute,
  anchorWork,
  workTime,
  dayLabel,
  pendingAnchors,
  anchorReview,
} from './anchors'
import { plan, basic, type Choices } from './sorcery'
import { Targeting } from './magic-panel'
import { type ArcaneView, type Cast, type Field } from './weave'
import { spellsOf } from './service'
import { able } from './play'
import { heldFast } from './arcana'

type Props = { v: ArcaneView; index: number; disabled: boolean; send: (m: Cast) => void }
export function AnchorWork({ v, index, disabled, send }: Props) {
  const { r, self } = v,
    s = r.pc[self],
    x = s.anchors[index],
    id = x.id
  const [days, setDays] = useState(1),
    [helpers, setHelpers] = useState<string[]>([])
  const [elapse, setElapse] = useState(false),
    [periodDays, period] = useState(0),
    [pick, choose] = useState('')
  const eligible = anchorHelpers(r, self, id).filter((k) => able(r.pc[k]) && !heldFast(r.pc[k]))
  const { period: label, required, done, ready } = anchorWork(x)
  const total = required || periodDays
  const [complete, finishNow] = useState(false)
  const remaining = total - done
  const workers = helpers.length + 1
  const credited = complete ? remaining / workers : days
  const { finish, available, extra, expires } = workTime(s, x, remaining, workers, credited)
  const options = ready ? increases(s, x) : []
  const selected = options.find((o) => o.field === pick)
  return (
    <details className="bc-anchor">
      <summary>
        Improve anchor · {ready ? 'Ready' : done + ' / ' + (required || 'GM') + ' days of work'}
      </summary>
      <small>
        Increase {x.later + 1} · {label || 'GM determines the period'} · 2 hours per worker each day
      </small>
      {x.work?.sessions.map((row, j) => (
        <small key={j}>
          {dayLabel(row.days)} · {[r.names[self], ...row.helpers].join(', ')}
        </small>
      ))}
      {ready ? (
        <div className="bc-line">
          <label>
            Add one augmentation
            <select value={pick} onChange={(e) => choose(e.target.value)}>
              <option value="">Choose effect…</option>
              {options.map((o) => (
                <option key={o.field} value={o.field}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={disabled || !selected}
            onClick={() => {
              if (selected)
                send({ action: 'improve', id, index, choices: { ...basic, spend: selected.spend } })
            }}
          >
            Apply increase
          </button>
        </div>
      ) : (
        <>
          {!required &&
            (v.gm ? (
              <label>
                GM agreed days of work
                <input
                  type="number"
                  min={1}
                  value={periodDays || ''}
                  onChange={(e) => period(+e.target.value)}
                />
              </label>
            ) : (
              <small>The GM must set the next period before work starts.</small>
            ))}
          {eligible.length > 0 && (
            <div className="bc-line">
              Assistants who know this spell
              {eligible.map((k) => (
                <label className="bc-check" key={k}>
                  <input
                    type="checkbox"
                    checked={helpers.includes(k)}
                    disabled={disabled || (helpers.length >= 3 && !helpers.includes(k))}
                    onChange={(e) =>
                      setHelpers(
                        e.target.checked ? [...helpers, k] : helpers.filter((j) => j !== k),
                      )
                    }
                  />
                  {r.names[k]}
                </label>
              ))}
            </div>
          )}
          <div className="bc-line">
            {!complete && (
              <label>
                Days worked together
                <input
                  type="number"
                  min={1}
                  max={Math.floor(finish)}
                  value={days || ''}
                  onChange={(e) => setDays(+e.target.value)}
                />
              </label>
            )}
            {total > 0 && (
              <label className="bc-check">
                <input
                  type="checkbox"
                  checked={complete}
                  onChange={(e) => finishNow(e.target.checked)}
                />
                Finish remaining work · {dayLabel(finish)}{' '}
                {workers === 1 ? 'alone' : 'for ' + workers + ' people'}
              </label>
            )}
          </div>
          {expires ? (
            <small role="alert">The anchor will expire before this work finishes.</small>
          ) : extra > 0 ? (
            <label className="bc-check">
              <input
                type="checkbox"
                checked={elapse}
                onChange={(e) => setElapse(e.target.checked)}
              />
              Advance the maker’s spells and anchors by {dayLabel(extra)}
            </label>
          ) : (
            !x.permanent && (
              <small>{dayLabel(available)} already elapsed · no further time deducted</small>
            )
          )}
          <button
            type="button"
            disabled={
              disabled ||
              credited <= 0 ||
              credited > finish ||
              (!complete && !Number.isInteger(days)) ||
              !total ||
              expires ||
              (!!extra && !elapse)
            }
            onClick={() =>
              send({
                action: 'work',
                id,
                index,
                choices: basic,
                work: { days: credited, helpers, required: total, elapse },
              })
            }
          >
            Record work
          </button>
          <small>Only record completed work. This does not advance Care or grant rest.</small>
        </>
      )}
    </details>
  )
}

export function Classify({ v, index, disabled, send }: Props) {
  const x = v.r.pc[v.self].anchors[index]
  return (
    <div className="bc-line">
      <small>Older anchor · confirm the original activation with the GM.</small>
      {(['condition', 'item'] as const).map((value) => (
        <button
          key={value}
          type="button"
          disabled={disabled}
          onClick={() => send({ action: 'classify', id: x.id, index, choices: basic, value })}
        >
          {value === 'item' ? 'Item or potion' : 'Conditional trigger'}
        </button>
      ))}
    </div>
  )
}
export type AnchorOrder = { pc: string; cast: Cast }
function Review({ v, index, disabled, send }: Props) {
  const s = v.r.pc[v.self],
    x = s.anchors[index]
  const [c, set] = useState<Choices>({ ...basic, distance: undefined })
  const sp = spellsOf(s).find((sp) => sp.id === x.id)
  const p = sp && plan(s, x.id, x.choices)
  if (!x.activation)
    return (
      <div className="bc-anchor">
        <b>
          {v.r.names[v.self]} · {sp?.name ?? x.id}
        </b>
        <p>{x.condition}</p>
        <Classify v={v} index={index} disabled={disabled} send={send} />
      </div>
    )
  return (
    <div className="bc-anchor">
      <div className="bc-row">
        <strong>
          {v.r.names[v.self]} · {sp?.name ?? x.id}
        </strong>
        <button
          type="button"
          disabled={disabled}
          onClick={() => send({ action: 'skipTrigger', index, id: x.id, choices: basic })}
        >
          Condition not met
        </button>
      </div>
      <p>
        {x.condition}
        {x.choices.keyed === 'name'
          ? ' · Private key'
          : x.choices.keyed === 'taglock'
            ? ' · Taglock'
            : ''}
      </p>
      {p && (
        <details>
          <summary>Review target and activate</summary>
          <small>{p.details}</small>
          <Targeting
            anchored
            saved={x.choices}
            v={v}
            p={p}
            c={c}
            change={(patch) => set({ ...c, ...patch })}
            disabled={disabled}
          />
          <button
            type="button"
            className="bc-primary"
            disabled={
              disabled ||
              (!['Self', 'None'].includes(p.reach) &&
                ((!c.target && !c.structure) || c.distance === undefined))
            }
            onClick={() => send({ action: 'trigger', id: x.id, choices: c, index })}
          >
            Condition met · activate
          </button>
        </details>
      )}
    </div>
  )
}
export function AnchorRound({
  field,
  disabled,
  send,
}: {
  field: Field
  disabled: boolean
  send: (o: AnchorOrder) => Promise<void>
}) {
  const due = pendingAnchors(field.f, field.r)
  if (!due.length) return null
  return (
    <section className="bc-war bc-anchors">
      <h3>Permanent anchors · start of round {field.f.round}</h3>
      <small>
        Check each condition before the first action. Measure from the anchored object or place.
      </small>
      {due.map(({ k, index }) => {
        const run = (cast: Cast) => send({ pc: k, cast })
        return (
          <Review
            key={
              field.f.round + '-' + k + '-' + anchorReview(field.f, field.r.pc[k], k, index).slot
            }
            v={{ ...field, self: k, gm: true, run }}
            index={index}
            disabled={disabled}
            send={run}
          />
        )
      })}
    </section>
  )
}
export function Permanence({ v, index, disabled, send }: Props) {
  const { r, self } = v,
    anchor = r.pc[self].anchors[index]
  const [others, select] = useState<string[]>([])
  const [costs, set] = useState<number[]>([10])
  const people = [self, ...others]
  const total = costs.reduce((a, b) => a + b, 0)
  const possible =
    total === 10 &&
    people.every(
      (k, j) =>
        canContribute(r.pc[k]) &&
        Number.isInteger(costs[j]) &&
        costs[j] > 0 &&
        r.pc[k]?.skills.power.rating > costs[j],
    )
  return (
    <details className="bc-anchor">
      <summary>Make permanent · spend 10 Power</summary>
      <small>
        Choose up to two other sorcerers. Agree how to divide the cost. Only advancement can restore
        this Power.
      </small>
      <div className="bc-line">
        {Object.keys(r.pc)
          .filter((k) => k !== self && (others.includes(k) || canContribute(r.pc[k])))
          .map((k) => (
            <label className="bc-check" key={k}>
              <input
                type="checkbox"
                checked={others.includes(k)}
                disabled={others.length === 2 && !others.includes(k)}
                onChange={(e) => {
                  const next = e.target.checked ? [...others, k] : others.filter((x) => x !== k)
                  select(next)
                  const count = next.length + 1
                  set(
                    Array.from(
                      { length: count },
                      (_, i) => Math.floor(10 / count) + Number(i < 10 % count),
                    ),
                  )
                }}
              />
              {r.names[k]}
            </label>
          ))}
      </div>
      <div className="bc-line">
        {people.map((k, j) => (
          <label key={k}>
            {r.names[k]} ·{' '}
            {canContribute(r.pc[k]) ? r.pc[k].skills.power.rating + '% Power' : 'Cannot contribute'}
            <input
              type="number"
              min={1}
              max={10}
              value={costs[j] || ''}
              onChange={(e) => set(costs.map((cost, i) => (i === j ? +e.target.value : cost)))}
            />
          </label>
        ))}
      </div>
      <button
        type="button"
        disabled={disabled || !possible}
        onClick={() =>
          send({
            action: 'permanent',
            id: anchor.id,
            index,
            choices: { ...basic, assistants: others },
            shares: costs,
          })
        }
      >
        Make permanent · {total} / 10 Power
      </button>
    </details>
  )
}
