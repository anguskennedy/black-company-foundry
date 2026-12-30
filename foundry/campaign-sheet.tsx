import { catalogue, equipmentItems } from './equipment'
import { SheetDialog } from './sheet-dialog'
import { useState } from 'react'
import { Coins, Dices, Plus } from 'lucide-react'
import { coins, units } from './stores'
import { skills, cap, type Skill } from '../src/rules/tables'
import { spells } from '../src/rules/spells'
import {
  initialField,
  fieldPlan,
  minimum,
  traumas,
  care,
  consequence,
  scar,
  headFlaws,
  recoverLost,
  nextDay,
  exposure,
  questions,
  marked,
  type Trauma,
  type Field,
  type Party,
} from './campaign'
import {
  allFeats,
  needsBackground,
  equipStock,
  flawsOf,
  featsOf,
  spellsOf,
  milestoneKinds,
  inventory,
  weight,
  quantity,
  loot,
  cash,
  funds,
  relieveStress,
  type Milestone,
} from './service'
import { keen, recoverWeapon, sick } from './arcana'
import { strengthLocked } from './service'
import { able, blocked, damage, stresses, locations, modes, type Live } from './play'
import { circumstances, trait } from './traits'
import { interrupt, type Patch } from './sorcery'
export type Request =
  | { type: 'field'; roller: string; move: Field }
  | { type: 'review'; bonus: string[] }
  | { type: 'finishEmpty' }
  | { type: 'accept' | 'head' }
  | { type: 'milestone'; choice: Milestone }
export type Campaign = {
  waiting?: string[]
  self: string
  party: Party
  gm: boolean
  run: (request: Request) => Promise<void>
}
export type PanelProps = Campaign & {
  s: Live
  disabled: boolean
  save: (patch: Patch) => void
  error: (e: unknown) => void
}
const options = (entries: readonly string[]) =>
  entries.map((k) => (
    <option value={k} key={k}>
      {cap(k)}
    </option>
  ))
function preview<T>(fn: () => T) {
  try {
    return { value: fn() }
  } catch (e) {
    return { issue: (e as Error).message }
  }
}
function apply(p: PanelProps, fn: () => Patch) {
  try {
    p.save(fn())
  } catch (e) {
    p.error(e)
  }
}
export function FieldPanel({ p, kind }: { p: PanelProps; kind: 'group' | 'trauma' | 'aid' }) {
  const { s, self, party, disabled, run } = p
  const keys = Object.keys(party)
  const group = kind === 'group',
    medical = kind === 'aid'
  const [roller, choose] = useState(self)
  const [choice, set] = useState<Field>({
    ...initialField,
    kind,
    participants: [self],
    target: medical ? (keys.find((k) => k !== self && party[k].s.damage >= 2) ?? self) : '',
    trauma: (s.trauma || 'Terror') as Trauma,
  })
  const id = party[roller] ? roller : self
  const who = party[id]
  const m = {
    ...choice,
    participants: choice.participants.filter((k) => party[k]),
    kind: kind === 'trauma' && s.recovery === 'power' ? ('follow' as const) : choice.kind,
  }
  const update = (patch: Partial<Field>) => set({ ...choice, ...patch })
  const select = (patch: Partial<Field>) =>
    update({ ...patch, higher: false, pay: false, context: [] })
  const plan = preview(() => fieldPlan(party, id, m))
  const a = plan.value
  const factors = a ? circumstances(who.s, a.test) : []
  const lowest = Math.min(
    ...m.participants.map((k) => minimum(party[k].s, m.skill, m.second).rating),
  )
  const patient = party[m.target]
  const wantsPatient = medical && !['recover'].includes(m.kind)
  const ready = who.owned && a && !disabled
  return (
    <div className="bc-flow bc-campaign">
      <section>
        <div className="bc-heading">
          <h3>{group ? 'Group and paired tests' : medical ? 'Treatment' : 'Resist trauma'}</h3>
          <small>{group ? 'p. 4' : medical ? 'pp. 10–12' : 'pp. 7–8'}</small>
        </div>
        {medical && (
          <p>
            On hand ·{' '}
            {inventory(who.s)
              .filter((i) => ['first-aid-pouch', 'surgeons-tools'].includes(i.id))
              .map((i) => i.name + ' × ' + i.quantity)
              .join(' · ') || 'check shared supplies'}
            . The GM decides scarcity. Treatment does not spend a kit automatically.
          </p>
        )}
        {group && (
          <>
            <div className="bc-line">
              <label>
                Skill
                <select
                  value={m.skill}
                  onChange={(e) =>
                    select({
                      skill: e.target.value as Skill,
                      second: m.second === e.target.value ? '' : m.second,
                    })
                  }
                >
                  {options(skills)}
                </select>
              </label>
              <label>
                Second skill
                <select
                  value={m.second}
                  onChange={(e) => select({ second: e.target.value as Skill | '' })}
                >
                  <option value="">None</option>
                  {options(skills.filter((x) => x !== m.skill))}
                </select>
              </label>
            </div>
            <p>
              Include everyone working on the task. The lowest rating sets the roller. The GM breaks
              ties. Tests for individual exposure to harm or trauma stay separate.
            </p>
            <div className="bc-squad">
              {keys.map((k) => {
                const { name, s: member, owned } = party[k],
                  inGroup = m.participants.includes(k)
                const { low, rating } = minimum(member, m.skill, m.second)
                return (
                  <div className="bc-row" key={k}>
                    <label className="bc-check">
                      <input
                        type="checkbox"
                        disabled={k === id || !able(member)}
                        checked={inGroup}
                        onChange={() =>
                          select({
                            participants: inGroup
                              ? m.participants.filter((x) => x !== k)
                              : [...m.participants, k],
                          })
                        }
                      />
                      {name}
                    </label>
                    <span>
                      {cap(m.skill)} {member.skills[m.skill].rating}%
                      {m.second
                        ? ' · ' + cap(m.second) + ' ' + member.skills[m.second].rating + '%'
                        : ''}
                    </span>
                    <small>
                      {!able(member)
                        ? 'Out'
                        : !inGroup
                          ? ''
                          : rating === lowest
                            ? 'Lowest · ' + cap(low)
                            : 'Risk 1 stress'}
                    </small>
                    <button
                      type="button"
                      disabled={!owned || !able(member)}
                      aria-pressed={k === id}
                      onClick={() => {
                        choose(k)
                        select({ participants: inGroup ? m.participants : [...m.participants, k] })
                      }}
                    >
                      {k === id ? 'Rolling' : 'Select'}
                    </button>
                  </div>
                )
              })}
            </div>
            {m.second && who.s.skills[m.skill].rating !== who.s.skills[m.second].rating && (
              <label className="bc-check">
                <input
                  type="checkbox"
                  checked={m.higher}
                  onChange={() => update({ higher: !m.higher, context: [] })}
                />
                Use the higher skill · risk 1 stress
              </label>
            )}
          </>
        )}
        {medical && (
          <>
            <div className="bc-line">
              <label>
                Treatment
                <select
                  value={m.kind}
                  onChange={(e) =>
                    select({
                      kind: e.target.value as Field['kind'],
                      target: ['rest', 'recover'].includes(e.target.value) ? self : m.target,
                    })
                  }
                >
                  {Object.entries(care)
                    .filter(([k]) => k !== 'surgery' || trait(s, 'Surgeon'))
                    .filter(([k]) => k !== 'stitches' || trait(s, 'Stitches'))
                    .map(([k, v]) => (
                      <option value={k} key={k}>
                        {v}
                      </option>
                    ))}
                </select>
              </label>
              {wantsPatient && (
                <label>
                  {m.kind === 'rest' ? 'Critical relief for' : 'Patient'}
                  <select value={m.target} onChange={(e) => select({ target: e.target.value })}>
                    {keys.map((k) => (
                      <option key={k} value={k}>
                        {party[k].name} · {damage[party[k].s.damage]}
                        {sick(party[k].s) ? ' · Sick' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {['recover', 'medicine', 'rest'].includes(m.kind) ? (
              <p>
                Choose Rest 3 days on the patient’s sheet before rolling. A failed sickness check
                worsens damage. Medicines replace the Strength test.
              </p>
            ) : (
              <p>
                For treatment during a fight, use the encounter board. A first aid attempt marks the
                patient Treated, even on failure. Surgery can remove the latest injury flaw.
              </p>
            )}
            {patient && wantsPatient && (
              <small>
                {[
                  patient.s.treated ? 'Treated' : '',
                  patient.s.infection ? 'Infection risk' : '',
                  !patient.owned ? 'GM reviews changes in chat' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            )}
          </>
        )}
        {kind === 'trauma' &&
          (m.kind === 'follow' ? (
            <p>Aftermath of {s.trauma} · Test Power. Failure requires a lasting consequence.</p>
          ) : (
            <div className="bc-line">
              {(Object.keys(traumas) as Trauma[]).map((t) => (
                <button
                  type="button"
                  key={t}
                  aria-pressed={m.trauma === t}
                  onClick={() => select({ trauma: t })}
                >
                  {t} · {cap(traumas[t].skill)}
                </button>
              ))}
            </div>
          ))}
      </section>
      <section className="bc-proposal">
        <div className="bc-line">
          <label>
            Situation
            <select
              disabled={!p.gm}
              value={m.adjust}
              onChange={(e) => update({ adjust: +e.target.value, pay: false })}
            >
              {[-3, -2, -1, 0, 1, 2, 3].map((n) => (
                <option value={n} key={n}>
                  {n === 0
                    ? 'Ordinary'
                    : Math.abs(n) + (n > 0 ? ' Edge' : ' Snag') + (Math.abs(n) > 1 ? 's' : '')}
                </option>
              ))}
            </select>
          </label>
          {a && a.net > 0 && a.net < 3 && !a.fixed && who.s.stress < 4 && (
            <label className="bc-check">
              <input type="checkbox" checked={m.edge} onChange={() => update({ edge: !m.edge })} />
              Risk stress for Edge
            </label>
          )}
          {a && a.net < 0 && a.net > -3 && !a.fixed && who.s.stress < 2 && (
            <label className="bc-check">
              <input type="checkbox" checked={m.pay} onChange={() => update({ pay: !m.pay })} />
              Take 1 stress to buy off Snag
            </label>
          )}
          {factors.map((x) => (
            <label className="bc-check" key={x.name}>
              <input
                type="checkbox"
                checked={m.context.includes(x.name)}
                onChange={() =>
                  update({
                    context: m.context.includes(x.name)
                      ? m.context.filter((n) => n !== x.name)
                      : [...m.context, x.name],
                  })
                }
              />
              {x.name} · {x.label}
            </label>
          ))}
        </div>
        {plan.issue ? (
          <p role="alert">{plan.issue}</p>
        ) : (
          a && (
            <>
              <div className="bc-row">
                <div>
                  <b>
                    {who.name} · {cap(a.test.skill)} {a.test.rating}%
                  </b>
                  {a.notes.map((n) => (
                    <small key={n}>{n}</small>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={!ready}
                  className="bc-primary"
                  onClick={() => {
                    run({ type: 'field', roller: id, move: m })
                    update({ adjust: 0 })
                  }}
                >
                  <Dices /> Roll · {modes[a.mode]}
                </button>
              </div>
            </>
          )
        )}
      </section>
    </div>
  )
}

export function TraumaPanel(p: PanelProps) {
  const { s, disabled, save } = p
  const [pick, set] = useState<Trauma>('Terror')
  const [name, choose] = useState('Stress'),
    [detail, describe] = useState('')
  const type = (s.trauma || pick) as Trauma
  const t = traumas[type]
  return (
    <div className="bc-flow bc-campaign">
      <section>
        <div className="bc-heading">
          <h3>{stresses[s.stress]}</h3>
          <small>Permanent minimum · {stresses[s.stressFloor]}</small>
        </div>
        <p>
          Only failed trauma can take a Broken soldier to Lost. Critical terror failure also costs
          the next action.
        </p>
        {s.panic && (
          <div className="bc-warning">
            Extreme terror · lose the next action.{' '}
            {!p.party[p.self].combat && (
              <button type="button" disabled={disabled} onClick={() => save({ panic: false })}>
                Action forfeited
              </button>
            )}
          </div>
        )}
      </section>
      {s.stress === 5 ? (
        <section className="bc-proposal">
          {!s.trauma && (
            <label>
              Cause
              <select value={pick} onChange={(e) => set(e.target.value as Trauma)}>
                {options(Object.keys(traumas))}
              </select>
            </label>
          )}
          <h3>
            {type} · {t.effect}
          </h3>
          <p>
            After one hour, return to Appalled and erase all advancement marks, including any
            pending review. Then test Power.
          </p>
          <button
            type="button"
            disabled={disabled}
            onClick={() => apply(p, () => recoverLost(s, type))}
          >
            One hour elapsed · clear marks
          </button>
        </section>
      ) : s.recovery === 'choice' ? (
        <section>
          <h3>Lasting consequence · {type}</h3>
          <div className="bc-line">
            <select aria-label="Consequence" value={name} onChange={(e) => choose(e.target.value)}>
              <option value="Stress">Permanent stress +1</option>
              {options(t.flaws.filter((x) => !trait(s, x)))}
            </select>
            {name === 'Phobia' && (
              <input
                aria-label="Fear"
                value={detail}
                onChange={(e) => describe(e.target.value)}
                placeholder="Describe the fear"
              />
            )}
            <button
              type="button"
              disabled={disabled}
              onClick={() => apply(p, () => consequence(s, name, detail))}
            >
              Apply consequence
            </button>
          </div>
        </section>
      ) : (
        <FieldPanel p={p} kind="trauma" />
      )}
      <section>
        <div className="bc-heading">
          <h3>Relief</h3>
          <small>Confirm the trigger with the GM</small>
        </div>
        <div className="bc-line">
          {['Rescue', 'Achievement', 'Downtime'].map((x) => (
            <button
              type="button"
              key={x}
              disabled={disabled || !!s.recovery || s.stress === relieveStress(s) || s.damage === 5}
              onClick={() => save({ stress: relieveStress(s) })}
            >
              {x} · −1 stress
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

export function CarePanel(p: PanelProps) {
  const { s, save, disabled, run } = p
  const [where, locate] = useState(s.injuries.at(-1) || '')
  const [head, pick] = useState('Bad Sight')
  return (
    <div className="bc-flow bc-campaign">
      {s.scarPending && (
        <section className="bc-proposal">
          <h3>Survived Dying · lasting flaw</h3>
          <div className="bc-line">
            <label>
              Location
              <select value={where} onChange={(e) => locate(e.target.value)}>
                <option value="">Select injury location</option>
                {options(locations)}
              </select>
            </label>
            {where === 'Head' && (
              <label>
                Head result
                <select value={head} onChange={(e) => pick(e.target.value)}>
                  {headFlaws.map((v, i) => (
                    <option key={v} value={v}>
                      {2 * i + 1}–{2 * i + 2} · {v}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              disabled={!where || disabled}
              onClick={() => apply(p, () => scar(s, where, head))}
            >
              Apply injury
            </button>
          </div>
          <small>
            Leg · Hobbled. Arm · One Arm. Torso · Ailing. Duplicates cost 10 points in the affected
            skill, down to 1%.
          </small>
        </section>
      )}
      {s.unconscious && s.injuries.includes('Head') && (
        <div className="bc-line">
          {s.headMinutes ? (
            <b>Head injury · {s.headMinutes} minutes unconscious</b>
          ) : (
            <button type="button" disabled={disabled} onClick={() => run({ type: 'head' })}>
              Roll duration · 1d10 minutes
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => save({ unconscious: false, headMinutes: 0 })}
          >
            Wake when time elapses
          </button>
        </div>
      )}
      <FieldPanel p={p} kind="aid" />
      <section>
        <div className="bc-heading">
          <h3>Time and conditions</h3>
          <small>
            Day {s.days + 1} · {s.restReady ? 'Recovery test ready' : 'GM confirms elapsed time'}
          </small>
        </div>
        <div className="bc-line">
          {strengthLocked(s) && (
            <small>
              Weakened · Strength cannot increase.{' '}
              {s.skills.strength.rating > 30
                ? 'Lose 1 in ' + (30 - s.weakenedDays) + ' days.'
                : 'No further monthly loss.'}
            </small>
          )}
          {s.infection &&
            (s.late ? (
              <span>First aid window closed</span>
            ) : (
              <button type="button" disabled={disabled} onClick={() => save({ late: true })}>
                One hour passed
              </button>
            ))}
          <button
            type="button"
            disabled={disabled || (s.damage >= 4 && !(p.gm && s.anchors.some((x) => !x.permanent)))}
            onClick={() => save(nextDay(s))}
          >
            {s.damage >= 4 && s.anchors.some((x) => !x.permanent) ? 'Age anchors 1 day' : 'New day'}
          </button>
          <button
            type="button"
            disabled={disabled || s.damage >= 4 || p.party[p.self].combat}
            onClick={() => save(nextDay(s, 3))}
          >
            Rest 3 days
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              save({
                ...interrupt(s, {}, true),
                'conditions.Drunk': false,
                'conditions.Exhausted': false,
              })
            }
          >
            Sleep 8 hours
          </button>
          {(['Exhausted', 'Drunk'] as const).map((c) => (
            <button type="button" key={c} disabled={disabled} onClick={() => save(exposure(s, c))}>
              Gain {c}
            </button>
          ))}
        </div>
        <small>
          New days refresh daily feats and turn untreated infection into sickness. Sleep ends
          concentration and preparations. A second source of exhaustion or drink causes sickness.
        </small>
      </section>
    </div>
  )
}

function EquipmentDialog({ p, cancel }: { p: PanelProps; cancel: () => void }) {
  const [custom, setCustom] = useState(false)
  const [id, pick] = useState('')
  const [stack, assign] = useState('')
  const [name, setName] = useState('')
  // Keep each draft independent while switching between the two ways to add gear.
  const catalogueAmounts = useState({ count: 1, lb: '' })
  const lootAmounts = useState({ count: 1, lb: '0' })
  const [{ count, lb }, setAmounts] = custom ? lootAmounts : catalogueAmounts
  const selected = custom ? undefined : catalogue.find((x) => x.id === id)
  const source = custom ? '' : stack
  const loose = inventory(p.s).filter((x) => x.id.startsWith('loot-') && x.quantity > 0)
  const from = loose.find((x) => x.id === source)
  // Preview the same inventory change we will save, including merged stacks.
  const ready = custom ? name.trim() && lb !== '' : selected && (source || lb !== '')
  const change = ready
    ? preview(() =>
        custom ? loot(p.s, name, count, +lb) : equipStock(p.s, id, count, +lb, source),
      )
    : undefined
  const patch = change?.value
  return (
    <SheetDialog
      className="bc-equipment"
      kicker={(p.party[p.self]?.name ?? p.s.enlistment.nickname) + ' · Kit'}
      title="Add equipment"
      cancel={cancel}
      disabled={p.disabled || !patch || (!!source && !from)}
      action={source ? 'Convert stack' : 'Add to kit'}
      confirm={() => {
        if (!patch) return
        cancel()
        p.save(patch)
      }}
    >
      <div className="bc-modes" role="group" aria-label="Equipment type">
        <button type="button" aria-pressed={!custom} onClick={() => setCustom(false)}>
          Catalogue
        </button>
        <button type="button" aria-pressed={custom} onClick={() => setCustom(true)}>
          Other gear and loot
        </button>
      </div>
      {custom ? (
        <label>
          Item name
          <input
            autoFocus
            type="text"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      ) : (
        <label>
          Equipment
          <select
            data-dialog-focus
            value={id}
            onChange={(e) => {
              const next = catalogue.find((x) => x.id === e.target.value)
              pick(e.target.value)
              setAmounts({ count: 1, lb: next?.lb?.toString() ?? '' })
            }}
          >
            <option value="">Choose equipment…</option>
            {['Melee', 'Ranged', 'Ammunition', 'Armour'].map((group) => (
              <optgroup key={group} label={group}>
                {catalogue
                  .filter((x) => x.group === group)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
      )}
      {selected && (
        <>
          <div className="bc-equipment-detail" aria-live="polite">
            <img
              src={equipmentItems.find((item) => item.system.key === id)?.img}
              alt=""
              width="44"
              height="44"
            />
            <div>
              <b>{selected.name}</b>
              <small>{selected.detail}</small>
            </div>
          </div>
          {(loose.length > 0 || source) && (
            <label>
              Source
              <select value={source} onChange={(e) => assign(e.target.value)}>
                <option value="">New equipment</option>
                {source && !from && (
                  <option value={source} disabled>
                    Stack unavailable
                  </option>
                )}
                {loose.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} × {x.quantity}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}
      {(custom || selected) && (
        <>
          {source ? (
            from && (
              <p>
                Replace {from.name} with {selected?.name}. Keep the same quantity and weight.
              </p>
            )
          ) : (
            <>
              <div className="bc-kit-fields">
                <label>
                  Quantity
                  <input
                    type="number"
                    min="1"
                    max="99999"
                    value={count || ''}
                    onChange={(e) => setAmounts({ count: +e.target.value, lb })}
                  />
                </label>
                <label>
                  Unit weight (lb)
                  <input
                    type="number"
                    min="0"
                    max="99999"
                    step="any"
                    value={lb}
                    onChange={(e) => setAmounts({ count, lb: e.target.value })}
                  />
                </label>
              </div>
              {selected && selected.lb === undefined && (
                <small>Agree the weight of one item with the GM.</small>
              )}
            </>
          )}
          {change?.issue && (
            <div className="bc-warning" role="alert">
              {change.issue}
            </div>
          )}
          {patch && !source && (
            <div className="bc-kit-total" aria-live="polite">
              Carried weight
              <b>
                {weight(p.s)} lb → {weight({ ...p.s, ...patch })} lb
              </b>
            </div>
          )}
        </>
      )}
    </SheetDialog>
  )
}
function MoneyDialog({ p, cancel }: { p: PanelProps; cancel: () => void }) {
  const [spend, setSpend] = useState(false)
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState(0)
  const wallet = funds(p.s)
  const value = Number(amount)
  const change =
    amount === ''
      ? undefined
      : preview(() => {
          if (!Number.isSafeInteger(value) || value < 1)
            throw Error('Enter a whole number of coins greater than zero.')
          if (spend && value > wallet[currency])
            throw Error('You have ' + wallet[currency] + ' ' + units[currency] + ' available.')
          return cash(p.s, spend ? -value : value, currency)
        })
  const patch = change?.value
  const verb = spend ? 'Spend' : 'Receive'
  return (
    <SheetDialog
      className="bc-money"
      kicker={(p.party[p.self]?.name ?? p.s.enlistment.nickname) + ' · Kit'}
      title="Pay and expenses"
      cancel={cancel}
      disabled={p.disabled || !patch}
      action={patch ? verb + ' ' + value + ' ' + units[currency] : verb + ' coins'}
      confirm={() => {
        if (!patch) return
        cancel()
        p.save(patch)
      }}
    >
      <div className="bc-kit-total">
        Current balance
        <b>{coins(wallet)}</b>
      </div>
      <div className="bc-modes" role="group" aria-label="Transaction">
        <button type="button" aria-pressed={!spend} onClick={() => setSpend(false)}>
          Receive
        </button>
        <button type="button" aria-pressed={spend} onClick={() => setSpend(true)}>
          Spend
        </button>
      </div>
      <div className="bc-kit-fields">
        <label>
          Amount
          <input
            data-dialog-focus
            type="number"
            inputMode="numeric"
            min="1"
            max="9999999"
            step="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label>
          Currency
          <select value={currency} onChange={(e) => setCurrency(+e.target.value)}>
            {['Copper', 'Silver', 'Gold'].map((name, i) => (
              <option key={name} value={i}>
                {name} ({units[i]})
              </option>
            ))}
          </select>
        </label>
      </div>
      <small>100 cp = 1 sp · 100 sp = 1 gp</small>
      {change?.issue && (
        <div role="alert" className="bc-warning">
          {change.issue}
        </div>
      )}
      {patch && (
        <div className="bc-kit-total" aria-live="polite">
          New balance
          <b>{coins(patch.wallet)}</b>
        </div>
      )}
    </SheetDialog>
  )
}
export function Supplies(p: PanelProps) {
  const { s, disabled, save } = p
  const [dialog, setDialog] = useState<'equipment' | 'money'>()
  const cancel = () => setDialog(undefined)
  if (dialog && disabled) cancel()
  return (
    <div className="bc-flow bc-campaign">
      <section>
        <div className="bc-heading">
          <h3>Stores and money</h3>
          <small>{s.savingsPeriods} six-month checks</small>
        </div>
        <p>Use Squad → Stores for supply transfers, pay, replacement and money tests.</p>
        {s.debts.map((d, i) => (
          <div key={i} className="bc-row">
            <span>{d.reason}</span>
            <b>Owes {d.cp} cp</b>
          </div>
        ))}
      </section>
      <section>
        <div className="bc-heading bc-kit-heading">
          <h3>Pay and expenses</h3>
          <strong>{coins(funds(s))}</strong>
          <button
            type="button"
            aria-haspopup="dialog"
            disabled={disabled}
            onClick={() => setDialog('money')}
          >
            <Coins aria-hidden="true" /> Receive or spend
          </button>
        </div>
        {dialog === 'money' && !disabled && <MoneyDialog p={p} cancel={cancel} />}
      </section>
      <section>
        <div className="bc-heading bc-kit-heading">
          <h3>Carried supplies</h3>
          <small>{weight(s)} lb including coins</small>
          <button
            type="button"
            aria-haspopup="dialog"
            disabled={disabled}
            onClick={() => setDialog('equipment')}
          >
            <Plus aria-hidden="true" /> Add equipment
          </button>
        </div>
        {dialog === 'equipment' && !disabled && <EquipmentDialog p={p} cancel={cancel} />}
        <div className="bc-grid">
          {inventory(s).map((i) => {
            const reserved = keen(s, i.id) ? 1 : 0
            return (
              <div key={i.id} className="bc-row bc-stack">
                <div>
                  <b>{i.name}</b>
                  <small>
                    {+(i.quantity * i.lb).toFixed(2)} lb{!i.quantity ? ' · depleted' : ''}
                    {reserved ? ' · 1 with Keenness · transfer in Stores' : ''}
                  </small>
                </div>
                <div className="bc-line">
                  <button
                    type="button"
                    aria-label={'Use ' + i.name}
                    disabled={disabled || i.quantity <= reserved}
                    onClick={() => save(quantity(s, i.id, i.quantity - 1))}
                  >
                    −
                  </button>
                  <input
                    key={i.quantity}
                    aria-label={'Quantity of ' + i.name}
                    type="number"
                    min={reserved}
                    max="99999"
                    defaultValue={i.quantity}
                    disabled={disabled}
                    onBlur={(e) => {
                      const v = +e.target.value
                      if (!e.target.value || v < reserved || v > 99999 || !Number.isInteger(v))
                        e.target.value = String(i.quantity)
                      else if (v !== i.quantity) save(quantity(s, i.id, v))
                    }}
                  />
                  <button
                    type="button"
                    aria-label={'Replace ' + i.name}
                    disabled={disabled || i.quantity === 99999}
                    onClick={() => save(quantity(s, i.id, i.quantity + 1))}
                  >
                    +
                  </button>
                </div>
              </div>
            )
          })}
        </div>
        {s.effects
          .filter((e) => e.id === 'keenness' && e.thrown)
          .map((e) =>
            p.party[p.self]?.combat ? (
              <small key={e.item}>Recover enchanted {e.item} on the board.</small>
            ) : (
              <button
                type="button"
                key={e.item}
                disabled={disabled}
                onClick={() => apply(p, () => recoverWeapon(s, e))}
              >
                Recover enchanted {e.item}
              </button>
            ),
          )}
      </section>
    </div>
  )
}
function Milestones({ p }: { p: PanelProps }) {
  const { s, disabled, gm, run } = p
  const [m, set] = useState<Milestone>({ kind: 'Skill', value: '', replace: -1, detail: '' })
  const fs = featsOf(s)
  const restricted = m.kind === 'Feat' && m.value === 'Sorcerer' && needsBackground(s)
  const values =
    m.kind === 'Skill'
      ? skills.filter((k) => s.skills[k].rating <= 70 && !(k === 'strength' && strengthLocked(s)))
      : m.kind === 'Feat'
        ? allFeats.map((t) => t.label)
        : m.kind === 'Remove flaw'
          ? flawsOf(s).map((t) => t.name)
          : m.kind === 'Spell'
            ? spells.map((sp) => sp.name)
            : null
  return (
    <section>
      <div className="bc-heading">
        <h3>Milestones</h3>
        <small>GM approval · one benefit after months of service</small>
      </div>
      {s.honours.map((v, i) => (
        <p key={i}>{v}</p>
      ))}
      {gm && (
        <div className="bc-line">
          <select
            aria-label="Milestone"
            value={m.kind}
            onChange={(e) =>
              set({ kind: e.target.value as Milestone['kind'], value: '', replace: -1, detail: '' })
            }
          >
            {options(milestoneKinds)}
          </select>
          {values ? (
            <select
              aria-label="Benefit"
              value={m.value}
              onChange={(e) => set({ ...m, value: e.target.value, detail: '', exception: false })}
            >
              <option value="">
                {m.kind === 'Skill' ? 'Choose skill · +10' : 'Choose benefit'}
              </option>
              {options(values)}
            </select>
          ) : (
            <input
              value={m.value}
              maxLength={120}
              aria-label="Benefit"
              placeholder={m.kind}
              onChange={(e) => set({ ...m, value: e.target.value })}
            />
          )}
          {m.kind === 'Feat' && (
            <select
              aria-label="Replace feat"
              value={m.replace}
              onChange={(e) => set({ ...m, replace: +e.target.value })}
            >
              <option value={-1}>Add a feat</option>
              {fs.map((f, i) => (
                <option key={i} value={i}>
                  Replace {f.name}
                </option>
              ))}
            </select>
          )}
          {m.kind === 'Feat' && m.value === 'Initiate' && (
            <small>Awarding Initiate gives GM permission.</small>
          )}
          {restricted && (
            <label className="bc-check">
              <input
                type="checkbox"
                checked={!!m.exception}
                onChange={(e) => set({ ...m, exception: e.target.checked })}
              />
              GM exception · {s.enlistment.background} does not meet the Priest, Shaman or Sorcerer
              requirement.
            </label>
          )}
          {m.kind === 'Feat' && ['Specialist', 'Spell Expert'].includes(m.value) && (
            <select
              aria-label="Speciality"
              value={m.detail}
              onChange={(e) => set({ ...m, detail: e.target.value })}
            >
              <option value="">Choose expertise</option>
              {options(m.value === 'Specialist' ? skills.map(cap) : spellsOf(s).map((x) => x.name))}
            </select>
          )}
          <button
            type="button"
            disabled={disabled || !m.value || !!s.review.length || (restricted && !m.exception)}
            onClick={() => {
              run({ type: 'milestone', choice: m })
              if (m.exception) set({ ...m, exception: false })
            }}
          >
            Award milestone
          </button>
        </div>
      )}
    </section>
  )
}
export function Session(p: PanelProps) {
  const { s, disabled, run } = p
  const [bonus, set] = useState(['', '', ''])
  const awards = s.sessionAwards
  const choices = bonus.map((key, i) => (awards[i] ? key : ''))
  const ready = preview(() => marked(s, choices))
  const waiting = p.waiting ?? []
  const markedSkills = skills.filter((k) => s.skills[k].advancement)
  return (
    <div className="bc-flow bc-campaign">
      <section>
        <div className="bc-heading">
          <h3>Session {s.squadSession || s.sessions + 1} · Advancement</h3>
          <small>{markedSkills.length} marked · maximum 99%</small>
        </div>
        {s.review.length ? (
          <>
            {s.review.map((e) => (
              <div className="bc-row" key={e.skill}>
                <b>{cap(e.skill)}</b>
                <span>
                  {e.roll} vs {e.rating}% ·{' '}
                  {e.dice.length ? e.dice.join(' + ') + ' on d4' : 'No increase'}
                </span>
                <strong>
                  {e.skill === 'strength' && strengthLocked(s)
                    ? 'Weakened · remains at ' + s.skills.strength.rating + '%'
                    : e.rating + '% → ' + (e.rating + e.gain) + '%'}
                </strong>
              </div>
            ))}
            <button
              className="bc-primary"
              type="button"
              disabled={disabled}
              onClick={() => {
                set(['', '', ''])
                run({ type: 'accept' })
              }}
            >
              Apply gains and clear reviewed marks
            </button>
          </>
        ) : (
          <>
            <p>{markedSkills.length ? markedSkills.map(cap).join(' · ') : 'No skills marked.'}</p>
            {waiting.length ? (
              <p role="status">
                Awaiting {waiting.join(', ')}. Finish player choices on Squad → Session.
              </p>
            ) : (
              !awards.length && (
                <p>
                  {s.squadSession
                    ? 'Player choices are included in the marks above.'
                    : 'Agree any extra marks per player on Squad → Session before rolling.'}
                </p>
              )
            )}
            {!!awards.length && (
              <strong>Squad decision · {awards.filter(Boolean).length} unanimous</strong>
            )}
            {!!awards.length &&
              questions.map((q, i) => (
                <div key={q} className="bc-row">
                  <span>
                    {q}
                    {awards.length ? (awards[i] ? ' · Yes' : ' · No') : ''}
                  </span>
                  <select
                    aria-label={q.split(' ·')[0]}
                    value={choices[i]}
                    disabled={disabled || blocked(s) || (!!awards.length && !awards[i])}
                    onChange={(e) => set(bonus.map((v, j) => (i === j ? e.target.value : v)))}
                  >
                    <option value="">No extra mark</option>
                    {options(
                      skills.filter(
                        (k) =>
                          !s.skills[k].advancement && (!choices.includes(k) || choices[i] === k),
                      ),
                    )}
                  </select>
                </div>
              ))}
            {blocked(s) && <p>Conditions prevent new marks.</p>}
            <div className="bc-proposal">
              <p>
                Roll d100 per marked skill. Failure earns 1d4, critical failure earns 2d4. Review
                results before changing ratings.
              </p>
              <button
                type="button"
                className="bc-primary"
                disabled={disabled || !!waiting.length || !ready.value?.length}
                onClick={() => run({ type: 'review', bonus: choices })}
              >
                <Dices />
                Roll advancement · {ready.value?.length ?? 0}
              </button>
              {ready.issue && <small>{ready.issue}</small>}
              {!!(awards.length || s.squadSession) &&
                !waiting.length &&
                ready.value?.length === 0 && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => run({ type: 'finishEmpty' })}
                  >
                    Finish without marks
                  </button>
                )}
            </div>
          </>
        )}
      </section>
      <Milestones p={p} />
    </div>
  )
}
