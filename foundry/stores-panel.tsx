import { useState } from 'react'
import { RollAdjustment } from './roll-ruling'
import { cap } from '../src/rules/tables'
import {
  coins,
  moneyPlan,
  moneyRoll,
  moneyTests,
  samples,
  transaction,
  units,
  type Move,
} from './stores'
import { funds, inventory, weight } from './service'
import { keen } from './arcana'
import { diceCount, modes, type Live } from './play'
import { trait } from './traits'
import type { View } from './squad-sheet'

const labels = {
  handoff: 'Transfer supplies',
  issue: 'Issue from stores',
  use: 'Use supplies',
  buy: 'Buy gear',
  lost: 'Lost gear',
  broken: 'Broken gear',
  pay: 'Record pay',
  settle: 'Pay debt or replace gear',
  sale: 'Sell loot',
  haggle: 'Haggler sale',
  gamble: 'Gambling',
  savings: 'Six months of savings',
  tonk: 'Settle a Tonk hand',
}
const itemActions = ['handoff', 'issue', 'use', 'buy', 'lost', 'broken', 'sale', 'haggle']
const noCost = ['handoff', 'issue', 'use', 'settle', 'savings']
const parse = (text: string) =>
  text.trim()
    ? text
        .trim()
        .split(/[ ,/]+/)
        .map(Number)
    : []
function list(s: Live, gm: boolean) {
  return (Object.keys(labels) as (keyof typeof labels)[]).filter(
    (k) => (gm || moneyTests.includes(k)) && (k !== 'haggle' || trait(s, 'Haggler')),
  )
}
export function Stores(v: View) {
  const { party, ids, gm, book } = v
  const [who, choose] = useState(v.preferred ?? '')
  const [group, assign] = useState<string[]>([])
  const [lot, setLot] = useState(0)
  const [day, setDay] = useState(0)
  const visible = ids.filter((k) => gm || party[k].owned)
  const pc = visible.includes(who) ? who : visible[0]
  const finds = (book.finds ?? [])
    .map((find, i) => ({ ...find, i }))
    .filter((x) => x.days > x.meals.length || x.meals.some((day) => day.length < 4))
  const find = finds.find((x) => x.i === lot) ?? finds[0]
  const days = find
    ? Array.from({ length: Math.min(find.meals.length + 1, find.days) }, (_, i) => i).filter(
        (i) => (find.meals[i]?.length ?? 0) < 4,
      )
    : []
  const current = days.includes(day) ? day : days[0]
  const already = find?.meals[current] ?? []
  const picked = group.filter((k) => ids.includes(k) && !already.includes(k))
  return (
    <>
      <section>
        <div className="bc-heading">
          <h3>Stores and money</h3>
          {gm && v.canReverse && (
            <button onClick={() => v.act({ kind: 'reverseDeal' })}>Reverse last transaction</button>
          )}
        </div>
        {pc ? (
          <div className="bc-line">
            <label>
              Soldier
              <select value={pc} onChange={(e) => choose(e.target.value)}>
                {visible.map((k) => (
                  <option key={k} value={k}>
                    {party[k].name}
                  </option>
                ))}
              </select>
            </label>
            <strong>{coins(funds(party[pc].s))}</strong>
            <small>{weight(party[pc].s)} lb carried</small>
          </div>
        ) : (
          <p>No assigned soldier available.</p>
        )}
        {pc &&
          party[pc].s.debts.map((d, i) => (
            <div key={i} className="bc-row">
              <span>{d.reason}</span>
              <b>Owes {d.cp} cp</b>
            </div>
          ))}
      </section>
      {pc && <Deal key={pc} v={v} pc={pc} />}
      <section>
        <div className="bc-heading">
          <h3>Foraged food and water</h3>
          <small>Up to four per day · p. 12</small>
        </div>
        {!find ? (
          <p>
            Use Hazards → Find food and water. Success feeds four for two days, critical success for
            five.
          </p>
        ) : (
          <>
            <div className="bc-line">
              <label>
                Find
                <select
                  value={find.i}
                  onChange={(e) => {
                    setLot(+e.target.value)
                    setDay(0)
                    assign([])
                  }}
                >
                  {finds.map((x) => (
                    <option key={x.i} value={x.i}>
                      #{x.i + 1} · {x.source} · {x.days} days
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Day
                <select
                  value={current}
                  onChange={(e) => {
                    setDay(+e.target.value)
                    assign([])
                  }}
                >
                  {days.map((i) => (
                    <option key={i} value={i}>
                      Day {i + 1} · {4 - (find.meals[i]?.length ?? 0)} places left
                    </option>
                  ))}
                </select>
              </label>
              {gm && (
                <button
                  className="bc-primary"
                  disabled={!picked.length}
                  onClick={async () => {
                    if (
                      await v.act({
                        kind: 'deal',
                        move: {
                          pc: picked[0],
                          action: 'feed',
                          index: find.i,
                          group: picked,
                          day: current,
                        },
                      })
                    )
                      assign([])
                  }}
                >
                  {picked.length
                    ? 'Feed ' + picked.length + ' for one day'
                    : 'Select soldiers to feed'}
                </button>
              )}
            </div>
            {gm && (
              <div className="bc-line">
                {ids.map((k) => (
                  <label key={k} className="bc-check">
                    <input
                      type="checkbox"
                      checked={already.includes(k) || picked.includes(k)}
                      disabled={
                        already.includes(k) ||
                        (already.length + picked.length >= 4 && !picked.includes(k))
                      }
                      onChange={(e) =>
                        assign(e.target.checked ? [...picked, k] : picked.filter((x) => x !== k))
                      }
                    />
                    {party[k].name}
                  </label>
                ))}
              </div>
            )}
            <small>This records one day of food and water. Carried rations stay in the pack.</small>
          </>
        )}
      </section>
    </>
  )
}
function Deal({ v, pc }: { v: View; pc: string }) {
  const { party, gm, ids, book } = v
  const s = party[pc].s
  const actions = list(s, gm)
  const [form, set] = useState<Partial<Move>>({})
  const [draw, enter] = useState('')
  const [extra, more] = useState('')
  const [prior, retry] = useState('')
  const [pending, send] = useState<number>()
  const sent = pending === book.revision
  const action = actions.find((a) => a === form.action) ?? actions[0]
  const update = (p: Partial<Move>) => {
    set({ ...form, mode: undefined, ...p })
    enter('')
    more('')
    retry('')
    send(undefined)
  }
  const items = inventory(s).filter((i) => i.quantity || ['issue', 'buy'].includes(action))
  const chosen = items.find((x) => x.id === form.item) ?? items[0]
  const test = moneyTests.includes(action)
  const usesItem = itemActions.includes(action)
  const enchanted =
    usesItem && !['issue', 'buy'].includes(action) && chosen && keen(s, chosen.id) > 0
  const mixed = enchanted && (form.qty ?? 1) < chosen.quantity
  const sale = ['sale', 'haggle'].includes(action)
  const amountTitle =
    action === 'pay'
      ? 'Full pay'
      : sale
        ? 'Value per item'
        : action === 'gamble' || action === 'tonk'
          ? 'Stake'
          : action === 'buy'
            ? 'Price per item'
            : 'Replacement per item'
  const currency = form.currency ?? 0
  const move: Move = {
    ...form,
    pc,
    action,
    item: chosen?.id,
    qty: form.qty ?? 1,
    enchanted: mixed ? form.enchanted : undefined,
    index: form.index ?? 0,
    currency,
    skill: form.skill ?? 'guile',
    period: s.savingsPeriods + 1,
  }
  let plan: ReturnType<typeof moneyPlan> | undefined
  let issue = '',
    summary = '',
    notes: string[] = [],
    faces = 0
  const dice = parse(draw),
    first = prior.trim() ? parse(prior) : undefined
  try {
    if (test) {
      plan = moneyPlan(book, party, move)
      if (gm && dice.length === diceCount(plan.mode)) {
        const result = moneyRoll(book, party, move, dice, first)
        faces = result.faces
        notes = result.lines
      }
    } else {
      const result = transaction(book, party, move)
      summary = result.line
      notes = result.lines
    }
  } catch (e) {
    const text = (e as Error).message
    if (text.includes('actual coin payment')) summary = text
    else issue = text
  }
  const role = (k: string) =>
    move.winners?.includes(k) ? 'winner' : move.group?.includes(k) ? 'loser' : ''
  const changeRole = (k: string, value: string) => {
    const winners = (move.winners ?? []).filter((x) => x !== k)
    const group = (move.group ?? []).filter((x) => x !== k)
    if (value === 'winner') winners.push(k)
    if (value === 'loser') group.push(k)
    update({ winners, group, dropped: group.includes(move.dropped ?? '') ? move.dropped : '' })
  }
  return (
    <section>
      <div className="bc-line">
        <label>
          Transaction
          <select
            value={action}
            onChange={(e) => {
              set({ action: e.target.value as Move['action'] })
              enter('')
              retry('')
              more('')
              send(undefined)
            }}
          >
            {actions.map((a) => (
              <option key={a} value={a}>
                {labels[a]}
              </option>
            ))}
          </select>
        </label>
        {usesItem && (
          <>
            <label>
              Item
              <select
                value={chosen?.id ?? ''}
                onChange={(e) =>
                  update({ item: e.target.value, qty: 1, amount: undefined, enchanted: undefined })
                }
              >
                {items.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.quantity} held
                  </option>
                ))}
              </select>
            </label>
            <label>
              Quantity
              <input
                type="number"
                min="1"
                value={move.qty || ''}
                onChange={(e) => update({ qty: +e.target.value, enchanted: undefined })}
              />
            </label>
            {mixed && (
              <label>
                Keenness
                <select
                  value={form.enchanted === undefined ? '' : String(form.enchanted)}
                  onChange={(e) =>
                    update({ enchanted: e.target.value ? e.target.value === 'true' : undefined })
                  }
                >
                  <option value="">Choose items</option>
                  <option value="false">Ordinary items only</option>
                  {action === 'handoff' && <option value="true">Include the enchanted item</option>}
                </select>
              </label>
            )}
          </>
        )}
        {action === 'handoff' && (
          <label>
            Recipient
            <select value={form.target ?? ''} onChange={(e) => update({ target: e.target.value })}>
              <option value="">Choose soldier</option>
              {ids
                .filter((k) => k !== pc)
                .map((k) => (
                  <option key={k} value={k}>
                    {party[k].name}
                  </option>
                ))}
            </select>
          </label>
        )}
        {action === 'pay' && (
          <label>
            Service
            <select
              value={form.recruit === undefined ? '' : String(form.recruit)}
              onChange={(e) =>
                update({ recruit: e.target.value === '' ? undefined : e.target.value === 'true' })
              }
            >
              <option value="">Confirm with GM</option>
              <option value="true">First year · half pay</option>
              <option value="false">Later years · full pay</option>
            </select>
          </label>
        )}
        {action === 'settle' && (
          <label>
            Outstanding
            <select value={move.index} onChange={(e) => update({ index: +e.target.value })}>
              {s.debts.map((d, i) => (
                <option key={i} value={i}>
                  {d.reason} · {d.cp} cp
                </option>
              ))}
            </select>
          </label>
        )}
        {!noCost.includes(action) && (
          <>
            <label>
              {amountTitle}
              <input
                type="number"
                min={action === 'broken' ? 0 : 1}
                value={move.amount ?? ''}
                onChange={(e) =>
                  update({ amount: e.target.value === '' ? undefined : +e.target.value })
                }
              />
            </label>
            <label>
              Coin
              <select value={currency} onChange={(e) => update({ currency: +e.target.value })}>
                {units.map((u, i) => (
                  <option key={u} value={i}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
            {usesItem && chosen && samples[chosen.id] && (
              <button onClick={() => update({ currency: 0, amount: samples[chosen.id] })}>
                Sample · {samples[chosen.id]} cp
              </button>
            )}
          </>
        )}
        {(action === 'haggle' ||
          (action === 'gamble' && s.skills.insight.rating === s.skills.guile.rating)) && (
          <label>
            Skill
            <select
              value={move.skill}
              onChange={(e) => update({ skill: e.target.value as 'guile' | 'insight' })}
            >
              <option value="guile">Guile</option>
              <option value="insight">Insight</option>
            </select>
          </label>
        )}
      </div>
      {usesItem && chosen && (
        <small>
          {+chosen.lb.toFixed(2)} lb each · {+(chosen.lb * (move.qty ?? 0)).toFixed(2)} lb total.
          Add new types of gear on Kit.
        </small>
      )}
      {action === 'broken' && (
        <p>
          Agree responsibility with the supply sergeant. Enter zero if the soldier owes nothing.
        </p>
      )}
      {sale && (
        <p>
          Sell captured loot for 10% of its value. A successful Haggler test raises that to 15%.
        </p>
      )}
      {action === 'savings' && (
        <p>
          Period {move.period} · Confirm that six months have passed. Test Command. Keep the savings
          die separate.
        </p>
      )}
      {action === 'gamble' && (
        <p>Use the lower of Guile and Insight. A critical failure costs twice the stake.</p>
      )}
      {action === 'tonk' && (
        <>
          <p>
            Record the hand played at the table. Each loser pays each winner. A draw requires no
            payment.
          </p>
          <div className="bc-line">
            {ids.map((k) => (
              <label key={k}>
                {party[k].name}
                <select value={role(k)} onChange={(e) => changeRole(k, e.target.value)}>
                  <option value="">Out</option>
                  <option value="winner">Winner</option>
                  <option value="loser">Loser</option>
                </select>
              </label>
            ))}
          </div>
          <div className="bc-line">
            <label className="bc-check">
              <input
                type="checkbox"
                checked={!!move.tonk}
                onChange={(e) => update({ tonk: e.target.checked, dropped: '' })}
              />
              All royal cards · double from every loser
            </label>
            {!move.tonk && (
              <label>
                Lost the drop
                <select
                  value={move.dropped ?? ''}
                  onChange={(e) => update({ dropped: e.target.value })}
                >
                  <option value="">No one</option>
                  {move.group?.map((k) => (
                    <option value={k} key={k}>
                      {party[k].name} · pays double
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </>
      )}
      {plan && (
        <>
          <div className="bc-line">
            <strong>
              {cap(plan.test.skill)} {plan.test.rating}%
            </strong>
            <RollAdjustment value={move.adjust} change={(adjust) => update({ adjust })} />
            <label>
              Roll
              <select
                value={plan.mode}
                onChange={(e) => update({ mode: e.target.value as Move['mode'] })}
              >
                {plan.options.map((k) => (
                  <option key={k} value={k}>
                    {modes[k]}
                  </option>
                ))}
              </select>
            </label>
            {plan.modifiers.map((line) => (
              <small key={line}>{line}</small>
            ))}
          </div>
          {gm && (
            <div className="bc-line">
              <label>
                Player’s {diceCount(plan.mode)}d100
                <input
                  type="text"
                  value={draw}
                  placeholder="Enter dice"
                  onChange={(e) => {
                    enter(e.target.value)
                    more('')
                  }}
                />
              </label>
              {trait(s, 'Stubborn') && (
                <label>
                  Stubborn · prior dice
                  <input value={prior} onChange={(e) => retry(e.target.value)} />
                </label>
              )}
              {faces > 0 && (
                <label>
                  Savings · 1d{faces}
                  <input
                    type="number"
                    min={1}
                    max={faces}
                    value={extra}
                    onChange={(e) => more(e.target.value)}
                  />
                </label>
              )}
            </div>
          )}
        </>
      )}
      <div className="bc-proposal">
        {summary && <b>{summary}</b>}
        {notes.map((n, i) => (
          <div key={i}>{n}</div>
        ))}
        {issue && <small role="alert">{issue}</small>}
        <button
          className="bc-primary"
          disabled={
            !!issue ||
            sent ||
            !!(test && gm && (!plan || dice.length !== diceCount(plan.mode) || (faces && !extra)))
          }
          onClick={async () => {
            if (
              await v.act({
                kind: 'deal',
                move,
                table:
                  gm && test
                    ? { dice, first, extra: faces ? Number(extra) : undefined }
                    : undefined,
              })
            ) {
              if (!gm) {
                set({ ...form, adjust: 0, mode: undefined })
                send(book.revision)
              } else {
                set({ action })
                enter('')
                retry('')
                more('')
              }
            }
          }}
        >
          {gm ? 'Review transaction' : sent ? 'Sent for GM review' : 'Roll and send to GM'}
        </button>
      </div>
    </section>
  )
}
