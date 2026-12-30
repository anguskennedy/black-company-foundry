import { sustainedFire, fireActions, fires } from './fire'
import { alterationFields, alterSpell } from './alterations'
import type { Effect } from './arcana'
import { SourceArea } from './source-area'
import { RollAdjustment } from './roll-ruling'
import { spellAreas } from './skirmish'
import { useState } from 'react'
import { spells, spellIssue, focusRituals } from '../src/rules/spells'
import { actions } from './play'
import { carriedAmmo, spellsOf } from './service'
import { profileFor, out } from './enemies'
import {
  exemptions,
  spellArea,
  canMaintain,
  fixedCastings,
  fireResponse,
  spellLuckPlan,
  onField,
  helperPoints,
  npcPlan,
  npcBudget,
  gifted,
  readingBlock,
  learning,
  type Cast,
  type ArcaneView,
} from './weave'
import { augmentationLimit, basic, remainingQuestions, type Choices, type Spell } from './sorcery'
import { effectsOf, mysticFields, magnitudeSense, heldFast } from './arcana'

const options: Record<string, string[]> = {
  'Fire Talent': ['Shape or extinguish', 'Ignite'],
  Charm: ['Calm cooperation', 'Friendly interest', 'Disinterest', 'Distraction'],
  Compulsion: ['Aversion', 'Command', 'Confusion', 'Fear', 'Sleep'],
  'Animal Charm': ['Number', 'Direction and health', 'Panic', 'Approach', 'Go', 'Train for a day'],
  'Earth Talent': ['Move', 'Loosen'],
  Elements: ['Earth', 'Fire', 'Light', 'Water', 'Wind'],
  'Water Talent': ['Flow', 'Condense', 'Evaporate', 'Fog'],
  Illusion: ['Two senses', 'Nullify', 'Isolate', 'Amplify', 'Speech', 'Overwhelming'],
  Healing: ['Ordinary harm', 'Magnitude wound'],
  Conjuring: ['Unseen', 'Observed'],
}
const names = (v: ArcaneView) =>
  Object.keys(v.r.names)
    .filter((k) => onField(v, k))
    .map((k) => (
      <option key={k} value={k}>
        {v.r.names[k]}
      </option>
    ))
const choices = (list: string[]) =>
  list.map((k) => (
    <option key={k} value={k}>
      {k}
    </option>
  ))
type Control = { v: ArcaneView; send: (m: Cast) => void; disabled: boolean }
type TargetProps = {
  v: ArcaneView
  anchored?: boolean
  saved?: Pick<Choices, 'spend' | 'exemptions'>
  ongoing?: boolean
  p: { reach: string; target: string; base: string; sp: Spell; effects?: Record<string, string> }
  c: Choices
  change: (x: Partial<Choices>) => void
  disabled: boolean
}
function FireLuck({
  v,
  c,
  change,
  disabled,
  id,
}: Pick<TargetProps, 'v' | 'c' | 'change' | 'disabled'> & { id: string }) {
  const { r, self } = v
  const n = r.npc[id]
  if (!n || heldFast(n) || out(n)) return null
  const { pc, people, enemy, assigned, risk } = fireResponse(v, self, id, c)
  const plan = r.pc[pc] && spellLuckPlan(r.pc[pc], 'fire-luck')
  const set = (value: NonNullable<Choices['fireLuck']>[string]) =>
    change({ fireLuck: { ...c.fireLuck, [id]: { ...c.fireLuck?.[id], ...value } } })
  return (
    <div className="bc-line">
      <strong>{r.names[id]} · Ignite</strong>
      {assigned ? (
        <span>{enemy ? 'Enemy · reverse Luck' : 'Ally · Luck'}</span>
      ) : (
        <select
          disabled={disabled}
          aria-label="NPC relationship"
          value={enemy ? 'enemy' : 'ally'}
          onChange={(e) => set({ enemy: e.target.value === 'enemy' })}
        >
          <option value="enemy">Enemy · reverse Luck</option>
          <option value="ally">Ally · Luck</option>
        </select>
      )}
      {people.length > 0 && (
        <label>
          Most affected soldier
          <select
            disabled={disabled}
            value={pc}
            onChange={(e) => set({ pc: e.target.value, risk: false })}
          >
            {!people.includes(pc) && (
              <option disabled value={pc}>
                Choose a soldier
              </option>
            )}
            {people.map((k) => (
              <option key={k} value={k}>
                {r.names[k]}
              </option>
            ))}
          </select>
        </label>
      )}
      {plan?.mode === 'edge' && (
        <label className="bc-check">
          <input
            type="checkbox"
            disabled={disabled}
            checked={risk}
            onChange={() => set({ pc, risk: !risk })}
          />
          Risk 1 stress · {plan.plus.join(' + ')}
        </label>
      )}
    </div>
  )
}
function Alterations({
  e,
  p,
  c,
  change,
  disabled,
}: Pick<TargetProps, 'p' | 'c' | 'change' | 'disabled'> & { e: Effect }) {
  const budget = Number(p.effects?.options ?? 1)
  const data = alterationFields(e)
  let preview
  try {
    preview = alterSpell(e, c, budget).summary
  } catch (error) {
    preview = (error as Error).message
  }
  return (
    <>
      <label>
        Alteration
        <select
          disabled={disabled}
          value={c.alteration === 'dispel' ? 'dispel' : 'change'}
          onChange={(ev) => change({ alteration: ev.target.value, revisions: {} })}
        >
          <option value="change">Change capacities</option>
          <option value="dispel">Dispel · {e.power + 1} options</option>
        </select>
      </label>
      {c.alteration !== 'dispel' &&
        data?.keys.map((key) => {
          const field = data.fields[key],
            start = e.spend?.[key] ?? 0
          return (
            <label key={key}>
              {field.label}
              <select
                disabled={disabled}
                value={c.revisions?.[key] ?? start}
                onChange={(ev) =>
                  change({ revisions: { ...c.revisions, [key]: Number(ev.target.value) } })
                }
              >
                {field.options.map(({ value, cost }, index) => {
                  const delta = cost - (field.options[start]?.cost ?? 0)
                  return (
                    <option
                      key={index}
                      value={index}
                      disabled={key === 'duration' && value === 'Concentration'}
                    >
                      {value} · {delta === 0 ? 'current' : (delta > 0 ? '+' : '') + delta + ' pts'}
                    </option>
                  )
                })}
              </select>
            </label>
          )
        })}
      <small>
        {budget} available · {preview}
      </small>
      {c.revisions?.area !== undefined && (
        <small>Confirm who is in the changed radius with the GM.</small>
      )}
    </>
  )
}
export function Exclusions({
  r,
  saved,
}: {
  r: ArcaneView['r']
  saved: Pick<Choices, 'spend' | 'exemptions'>
}) {
  if (!saved.spend.exempt) return null
  const names =
    saved.exemptions?.actors
      ?.map((ref) => Object.keys(r.names).find((id) => (r.refs?.[id] ?? id) === ref))
      .map((id) => (id ? r.names[id] : 'Outside roster')) ?? []
  return (
    <small>
      Exempt ·{' '}
      {[...names, saved.exemptions?.site, saved.exemptions?.objects].filter(Boolean).join(', ')} ·{' '}
      {saved.spend.exempt} points
    </small>
  )
}
export function Targeting({
  v,
  p,
  c,
  change,
  disabled,
  anchored = false,
  saved,
  ongoing,
}: TargetProps) {
  const { r, self } = v,
    fixed = ['Self', 'None'].includes(p.reach),
    target = fixed ? self : c.target || self,
    site = v.combat && p.base === 'Blast' && !v.f.site?.destroyed ? v.f.site : null,
    structure = !!c.structure
  let area: ReturnType<typeof spellArea> | undefined,
    warning = ''
  if (anchored && !fixed && !c.target && !structure) warning = 'Choose the target or centre.'
  else if (anchored && !fixed && c.distance === undefined)
    warning = 'Measure from the anchor to the target or centre.'
  else
    try {
      area = spellArea(v, self, p.reach, p.target, c, p.base, anchored)
    } catch (e) {
      warning = (e as Error).message
    }
  const ids = Object.keys(r.names).filter((k) => onField(v, k)),
    pc = r.pc[target],
    npc = r.npc[target]
  const exempt = saved ?? c
  const selected = exempt.exemptions?.actors ?? []
  const ref = (id: string) => r.refs?.[id] ?? id
  const radius = p.target.includes('radius')
  let affected = area?.ids ?? [],
    siteHit = structure
  let issue = ''
  try {
    const result = exemptions(
      r,
      affected,
      p.target,
      { ...c, spend: exempt.spend, exemptions: exempt.exemptions },
      !!saved,
      !!c.spend.anchor,
    )
    affected = affected.filter((id) => !result.skip.has(id))
    siteHit = structure && !result.site
  } catch (error) {
    issue = (error as Error).message
  }
  const counter = effectsOf(pc ?? npc).find((e) => (e.casting ?? e.id) === c.counterId)
  const list = options[p.base]
  const multi = (key: 'targets' | 'assistants' | 'masks', keys: string[]) =>
    keys.map((k) => {
      const current = c[key] ?? [],
        checked = current.includes(k)
      return (
        <label className="bc-check" key={k}>
          <input
            type="checkbox"
            disabled={disabled}
            checked={checked}
            onChange={() => {
              const next = checked ? current.filter((x) => x !== k) : [...current, k]
              change({
                [key]: next,
                ...(key === 'assistants'
                  ? {
                      helpers: helperPoints(next.length),
                      assistanceBonus: next.reduce((n, id) => n + r.pc[id].magnitude, 0),
                    }
                  : {}),
              })
            }}
          />
          {r.names[k]}
        </label>
      )
    })
  const help = Object.keys(r.pc).filter((k) => k !== self && onField(v, k) && gifted(r.pc[k]))
  const gear = pc
    ? [
        ...new Map(
          actions(pc).attacks.map((a) => [
            a.weapon!.ammunition?.id ?? a.weapon!.id,
            a.weapon!.ammunition?.name ?? a.name,
          ]),
        ).entries(),
      ]
    : npc
      ? profileFor(npc).weapons.map((w) => [w.name, w.name])
      : []
  return (
    <div className="bc-arcana">
      {p.base === 'Blast' &&
        (anchored || r.pc[self]?.anchors.some((x) => x.id === p.sp.id) || !r.pc[self]) && (
          <label>
            Long-range Luck · most affected soldier
            <select
              value={c.affected ?? ''}
              onChange={(e) => change({ affected: e.target.value || undefined })}
            >
              <option value="">Caster if able</option>
              {ids
                .filter((k) => r.pc[k])
                .map((k) => (
                  <option value={k} key={k}>
                    {r.names[k]}
                  </option>
                ))}
            </select>
          </label>
        )}
      {['Blast', 'Fire Talent'].includes(p.base) && (
        <SourceArea
          areas={spellAreas(r, p.sp.id)}
          disabled={disabled}
          value={c.sourceArea}
          change={(sourceArea) => change({ sourceArea })}
        />
      )}
      <div className="bc-line">
        {!fixed && (
          <label>
            Target or centre
            <select
              value={structure ? '@site' : anchored && !c.target ? '' : target}
              onChange={(e) => {
                const position = e.target.value === '@site'
                change({
                  target: position ? '' : e.target.value,
                  sourceArea: undefined,
                  structure: position ? site?.name : undefined,
                  ...(position || structure || anchored
                    ? { distance: undefined, targets: [] }
                    : {}),
                  item: '',
                  counterId: '',
                  revisions: {},
                  alteration: undefined,
                })
              }}
            >
              {anchored && (
                <option value="" disabled>
                  Choose the target
                </option>
              )}
              {!structure && !onField(v, target) && (
                <option disabled value={target}>
                  Choose a target
                </option>
              )}
              {names(v)}
              {site && <option value="@site">Structure · {site.name}</option>}
            </select>
          </label>
        )}
        {(anchored || !v.combat || structure) && !fixed && (anchored || p.reach !== 'Touch') && (
          <label>
            {anchored
              ? 'From anchor · yd'
              : structure
                ? 'Distance to structure · yd'
                : 'Distance · yd'}
            <input
              type="number"
              min={0}
              value={c.distance ?? (structure || anchored ? '' : 0)}
              onChange={(e) =>
                change({ distance: e.target.value === '' ? undefined : +e.target.value })
              }
            />
          </label>
        )}
        {list && !anchored && !ongoing && (
          <label>
            Intent
            <select value={c.note || list[0]} onChange={(e) => change({ note: e.target.value })}>
              {choices(list)}
            </select>
          </label>
        )}
        {p.base === 'Force' && pc && (
          <label>
            Force target
            <select value={c.item || ''} onChange={(e) => change({ item: e.target.value })}>
              <option value="">Move a creature or object</option>
              {carriedAmmo(pc).map(({ id, name }) => (
                <option key={id} value={id}>
                  {name} · next shot within {p.reach}
                </option>
              ))}
            </select>
          </label>
        )}
        {p.base === 'Keenness' && (
          <label>
            Weapon
            <select value={c.item || 'unarmed'} onChange={(e) => change({ item: e.target.value })}>
              <option value="unarmed">Unarmed</option>
              {gear
                .filter(([x]) => x !== 'unarmed')
                .map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>
      {!structure && (!anchored || c.target) && target === self && p.base === 'Blast' && (
        <small role="alert">
          Blast is centred on the caster. Select another target to direct it away.
        </small>
      )}
      {warning ? (
        <small role="alert">{warning}</small>
      ) : (
        <small>
          {v.combat
            ? (structure || anchored ? 'Entered' : 'Measured') + ' · ' + area?.d + ' yd · '
            : ''}
          Affected ·{' '}
          {[siteHit && c.structure, ...affected.map((k) => r.names[k])]
            .filter(Boolean)
            .join(', ') || 'None'}
        </small>
      )}
      {(!v.combat || structure) && p.target.includes('radius') && (
        <div className="bc-line">
          Also in area{' '}
          {multi(
            'targets',
            ids.filter((k) => structure || k !== target),
          )}
        </div>
      )}
      {!saved && (radius || !!c.spend.exempt) && (
        <section className="bc-held">
          <label>
            Exemption points · GM approval
            <select
              disabled={disabled}
              value={c.spend.exempt ?? 0}
              onChange={(e) => {
                const n = Number(e.target.value)
                change({
                  spend: { ...c.spend, exempt: n },
                  exemptions: n ? c.exemptions : undefined,
                })
              }}
            >
              {Array.from({ length: augmentationLimit + 1 }, (_, i) => (
                <option key={i} value={i}>
                  {i || 'None'}
                </option>
              ))}
            </select>
          </label>
          {!!c.spend.exempt && (
            <>
              <small>Agree the total cost with the GM. Check only those to leave out.</small>
              <div className="bc-line">
                {ids
                  .filter((id) => area?.ids.includes(id) || selected.includes(ref(id)))
                  .map((id) => {
                    const checked = selected.includes(ref(id))
                    return (
                      <label className="bc-check" key={id}>
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={checked}
                          onChange={() =>
                            change({
                              exemptions: {
                                ...c.exemptions,
                                actors: checked
                                  ? selected.filter((x) => x !== ref(id))
                                  : [...selected, ref(id)],
                              },
                            })
                          }
                        />
                        {r.names[id]}
                      </label>
                    )
                  })}
                {(structure || c.exemptions?.site) && (
                  <label className="bc-check">
                    <input
                      type="checkbox"
                      checked={!!c.exemptions?.site}
                      onChange={(e) =>
                        change({
                          exemptions: {
                            ...c.exemptions,
                            site: e.target.checked ? c.structure : undefined,
                          },
                        })
                      }
                    />
                    {c.exemptions?.site || c.structure}
                  </label>
                )}
              </div>
              <label>
                Other exempt objects · GM resolves
                <input
                  maxLength={160}
                  value={c.exemptions?.objects ?? ''}
                  onChange={(e) =>
                    change({ exemptions: { ...c.exemptions, objects: e.target.value } })
                  }
                />
              </label>
              <Exclusions r={r} saved={c} />
            </>
          )}
        </section>
      )}
      {saved && <Exclusions r={r} saved={saved} />}
      {issue && <small role="alert">{issue}</small>}
      {p.base === 'Fire Talent' &&
        (c.note === 'Ignite' ||
          anchored ||
          r.pc[self]?.prepared.some((x) => x.id === p.sp.id) ||
          r.pc[self]?.anchors.some((x) => x.id === p.sp.id && x.choices.note === 'Ignite')) &&
        affected.map((id) => (
          <FireLuck key={id} id={id} v={v} c={c} change={change} disabled={disabled} />
        ))}
      {p.base === 'Affliction' && (
        <div className="bc-line">Protected by mask {multi('masks', affected)}</div>
      )}
      {['Dispel', 'Thaumaturgy'].includes(p.base) && (
        <div className="bc-line">
          <label>
            Active spell
            <select
              value={c.counterId || ''}
              onChange={(e) =>
                change({ counterId: e.target.value, revisions: {}, alteration: undefined })
              }
            >
              <option value="">Choose…</option>
              {effectsOf(pc ?? npc).map((e) => (
                <option key={e.casting ?? e.id} value={e.casting ?? e.id}>
                  {e.name} {e.item} · {e.caster} · {e.power}
                </option>
              ))}
            </select>
          </label>
          {p.base === 'Thaumaturgy' && counter && (
            <Alterations e={counter} p={p} c={c} change={change} disabled={disabled} />
          )}
        </div>
      )}
      {['Charm', 'Compulsion'].includes(p.base) && (
        <>
          <small>Ends on danger. No effect in combat. Confirm sleepiness for Sleep.</small>
          <label className="bc-check">
            <input
              type="checkbox"
              checked={!!c.willing}
              onChange={() => change({ willing: !c.willing })}
            />
            Willing sorcerer
          </label>
        </>
      )}
      {c.taglock && (
        <label>
          Taglock owner
          <select value={c.tag || ''} onChange={(e) => change({ tag: e.target.value })}>
            <option value="">Choose…</option>
            {names(v)}
          </select>
        </label>
      )}
      {!!c.spend.anchor && !anchored && (
        <>
          <label>
            Activation
            <select
              value={c.activation ?? 'condition'}
              onChange={(e) => change({ activation: e.target.value as Choices['activation'] })}
            >
              <option value="condition">Conditional trigger</option>
              <option value="item">Deliberate use · item or potion</option>
            </select>
          </label>
          <label>
            {c.activation === 'item'
              ? 'Item or potion · describe use'
              : 'Object or place · trigger'}
            <input
              type="text"
              disabled={c.keyed === 'name'}
              value={c.trigger || ''}
              maxLength={180}
              placeholder="Describe contact and condition without secret names"
              onChange={(e) => change({ trigger: e.target.value })}
            />
          </label>
          <label>
            Keyed to a particular person
            <select
              value={c.keyed ?? ''}
              onChange={(e) =>
                change({
                  keyed: (e.target.value || undefined) as Choices['keyed'],
                  trigger:
                    e.target.value === 'name'
                      ? 'Private condition agreed with the GM'
                      : c.keyed === 'name'
                        ? ''
                        : c.trigger,
                })
              }
            >
              <option value="">No</option>
              <option value="taglock">Taglock confirmed</option>
              <option value="name">True name confirmed privately</option>
            </select>
          </label>
          <small>
            Touch the object or place when casting. Use a public description. Never enter a true
            name.
          </small>
        </>
      )}
      {!!c.spend.blend && !anchored && (
        <>
          <div className="bc-line">
            <label>
              Paired caster
              <select
                value={c.partner || self}
                onChange={(e) =>
                  change({ partner: e.target.value, blendWith: '', simultaneous: false })
                }
              >
                {ids
                  .filter((k) => r.pc[k] && gifted(r.pc[k]) && !r.pc[k].severed)
                  .map((k) => (
                    <option key={k} value={k}>
                      {k === self ? 'I cast both' : r.names[k]}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Paired spell
              <select
                value={c.blendWith || ''}
                onChange={(e) => change({ blendWith: e.target.value })}
              >
                <option value="">Choose…</option>
                {r.pc[c.partner || self] &&
                  spellsOf(r.pc[c.partner || self])
                    .filter((x) => x.id !== p.sp.id)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
              </select>
            </label>
          </div>
          {c.partner && c.partner !== self && (
            <label className="bc-check">
              <input
                type="checkbox"
                checked={!!c.simultaneous}
                onChange={(e) => change({ simultaneous: e.target.checked })}
              />
              Both sorcerers cast at the same time
            </label>
          )}
          <small>
            Each spell spends one augmentation. Resolve the first roll and any GM approval before
            the second roll. The GM decides the combined effect.
          </small>
        </>
      )}
      {!list && !anchored && (
        <input
          type="text"
          aria-label="Spell intent"
          value={c.note || ''}
          placeholder="Describe the effect or question"
          onChange={(e) => change({ note: e.target.value })}
        />
      )}
      {!saved && !anchored && help.length > 0 && r.pc[self] && (
        <details>
          <summary>Assistants · +{c.helpers + (c.assistanceBonus ?? 0)}</summary>
          <div className="bc-line">{multi('assistants', help)}</div>
          <small>Each risks 1 stress on the control test.</small>
        </details>
      )}
    </div>
  )
}

function FixedSpell({
  v,
  row,
  send,
  disabled,
}: Control & { row: ReturnType<typeof fixedCastings>[number] }) {
  const { r, self, gm } = v
  const s = r.pc[self]
  const { effect: e, index, target } = row
  const [linked, setLinked] = useState<string[]>([])
  const others = e.casting
    ? []
    : fixedCastings(r, self).filter(
        (x) => x.target !== target && !x.effect.casting && x.effect.id === e.id,
      )
  const command = (action: 'end' | 'focus') =>
    send({
      action,
      id: e.id,
      index,
      target,
      casting: e.casting,
      choices: basic,
      ...(others.length && gm ? { legacyTargets: [target, ...linked] } : {}),
    })
  return (
    <section className="bc-held">
      <b>
        {e.name} · {r.names[target]}
        {e.item ? ' · ' + e.item : ''}
      </b>
      <small>
        {e.details} ·{' '}
        {e.seconds >= 3600 ? +(e.seconds / 3600).toFixed(2) + ' hr' : e.seconds + ' sec'} remaining
      </small>
      {!!others.length && (
        <small>
          Older spell ·{' '}
          {gm
            ? 'Include only recipients of this same casting.'
            : 'Ask the GM to confirm the recipients.'}
        </small>
      )}
      {gm &&
        others.map((x) => (
          <label key={x.target} className="bc-check">
            <input
              type="checkbox"
              checked={linked.includes(x.target)}
              onChange={(event) =>
                setLinked(
                  event.target.checked
                    ? [...linked, x.target]
                    : linked.filter((k) => k !== x.target),
                )
              }
            />
            {r.names[x.target]} {x.effect.item}
          </label>
        ))}
      {(gm || !others.length) && (
        <div className="bc-line">
          <button type="button" disabled={disabled} onClick={() => command('end')}>
            End spell
          </button>
          {canMaintain(s) && !s.focus.id && spellsOf(s).some((sp) => sp.id === e.id) && (
            <button type="button" disabled={disabled} onClick={() => command('focus')}>
              Convert to focus
            </button>
          )}
        </div>
      )}
    </section>
  )
}
function DirectFire({ v, send, disabled, raw }: Control & { raw: string }) {
  const [c, set] = useState<Choices>({ ...basic, note: fireActions[0] })
  if (!raw)
    return (
      <small>
        Older Fire Talent · confirm its capacities and resolve fire effects with the GM.
      </small>
    )
  let p: ReturnType<typeof sustainedFire>
  try {
    p = sustainedFire(raw)
  } catch {
    return <small role="alert">Check the stored Fire Talent capacities with the GM.</small>
  }
  const max = p.focus.spend.fire ?? 0
  const reduce = c.note === fireActions[3]
  const levels = reduce ? [1, 2] : Array.from({ length: max + 1 }, (_, i) => i)
  return (
    <section className="bc-held">
      <b>Direct Fire Talent · 1 action</b>
      <small>
        {p.reach} · {p.target} · up to {fires[max]} fire. Only Ignite causes a new damage response.
      </small>
      <div className="bc-line">
        <label>
          Fire action
          <select
            value={c.note}
            onChange={(e) => set({ ...c, note: e.target.value, fireLevel: undefined })}
          >
            {choices(fireActions)}
          </select>
        </label>
        {c.note !== fireActions[0] && (
          <label>
            Severity
            <select
              value={c.fireLevel ?? (reduce ? 1 : max)}
              onChange={(e) => set({ ...c, fireLevel: Number(e.target.value) })}
            >
              {levels.map((i) => (
                <option key={i} value={i}>
                  {fires[i]}
                  {reduce ? ' → ' + fires[i - 1] : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Fire or source
          <input
            value={c.fireSource ?? ''}
            maxLength={120}
            placeholder="Describe for the GM"
            onChange={(e) => set({ ...c, fireSource: e.target.value })}
          />
        </label>
      </div>
      <Targeting
        ongoing
        saved={p.focus}
        v={v}
        p={p}
        c={c}
        disabled={disabled}
        change={(x) => set({ ...c, ...x })}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => send({ action: 'sustain', id: 'fire-talent', choices: c })}
      >
        Direct fire · GM review
      </button>
    </section>
  )
}
export function Arcana({ v, send, disabled }: Control) {
  const { r, self, gm, combat } = v,
    s = r.pc[self],
    a = s ?? r.npc[self]
  const [level, setLevel] = useState(a.magnitude ?? 0),
    [field, setField] = useState(a.field ?? 'ordinary')
  const [pick, setPick] = useState(''),
    [method, methodSet] = useState('Tutor'),
    [risk, setRisk] = useState(false)
  const [power, powerSet] = useState(0),
    [target, choose] = useState(self),
    [study, select] = useState('both')
  const [confirm, confirmSet] = useState(false)
  const [exception, allowReading] = useState(false)
  const reading = s && readingBlock(s)
  const usesBook = method === 'Both' || method === 'Grimoire'
  const blockedStudy = !!reading && usesBook && !(gm && exception)
  const learned = s ? spellsOf(s) : [],
    available = spells.filter((x) => !spellIssue(x, learned))
  const id = available.find((x) => x.id === pick)?.id || available[0]?.id
  const [adjustments, setAdjustments] = useState({ study: 0, finding: 0, spirit: 0 })
  const adjustment = (section: keyof typeof adjustments) => (
    <RollAdjustment
      value={adjustments[section]}
      change={(n) => setAdjustments({ ...adjustments, [section]: n })}
    />
  )
  const act = (action: Cast['action'], extra: Partial<Cast> = {}) => {
    const section = action === 'study' || action === 'finding' ? action : 'spirit'
    const adjust = ['study', 'finding', 'guilt', 'resist', 'abjure'].includes(action)
      ? adjustments[section]
      : 0
    send({ action, id: s?.focus.id || '', choices: { ...basic, adjust }, risk, target, ...extra })
    if (adjust) setAdjustments({ ...adjustments, [section]: 0 })
  }
  const testRisk = (
    <label className="bc-check">
      <input type="checkbox" checked={risk} onChange={() => setRisk(!risk)} />
      Risk stress when eligible
    </label>
  )
  const powerChoice = (
    <label>
      Spirit Magnitude
      <select value={power} onChange={(e) => powerSet(+e.target.value)}>
        {choices(['0', '1', '2', '3', '4'])}
      </select>
    </label>
  )
  const victim = (
    <label>
      Subject
      <select value={target} onChange={(e) => choose(e.target.value)}>
        {names(v)}
      </select>
    </label>
  )
  return (
    <fieldset disabled={disabled} className="bc-arcana" data-section="magic" tabIndex={-1}>
      {s?.focus.id && !spellsOf(s).some((sp) => sp.id === s.focus.id) && (
        <button type="button" onClick={() => act('stop')}>
          End item concentration
        </button>
      )}
      {!!r.npc[self]?.magicFocus && (
        <button type="button" onClick={() => act('stop')}>
          End {r.npc[self].magicFocus}
        </button>
      )}
      {(s?.focus.id ?? r.npc[self]?.magicFocus) === 'fire-talent' && canMaintain(a) && (
        <DirectFire
          key={a.fireFocus}
          raw={a.fireFocus ?? ''}
          v={v}
          send={send}
          disabled={disabled}
        />
      )}
      {s?.battleEdge && <b>Company victory · Edge on next test</b>}
      {s && fixedCastings(r, self).length > 0 && (
        <>
          <h4>Your fixed spells</h4>
          {fixedCastings(r, self).map((row) => (
            <FixedSpell
              key={row.target + '-' + (row.effect.casting ?? row.index)}
              v={v}
              row={row}
              send={send}
              disabled={disabled}
            />
          ))}
        </>
      )}
      {effectsOf(a).map((e, index) => (
        <section key={e.casting ?? e.id} className="bc-held">
          <b>
            {e.name} · {e.caster} · {e.power} aug.
          </b>
          <small>
            {e.details} {e.note} {e.amount ? ' · ' + (e.amount + Number(e.boosted)) + ' steps' : ''}
            {e.boosted && ' · includes +1 until next action'}
          </small>
          <div className="bc-line">
            <span>
              {e.seconds
                ? e.seconds >= 3600
                  ? +(e.seconds / 3600).toFixed(2) + ' hr'
                  : e.seconds + ' sec'
                : e.duration}
            </span>
            {!(s && e.seconds && e.source === (r.refs?.[self] ?? self)) &&
              (gm || e.source === (r.refs?.[self] ?? self)) && (
                <button
                  type="button"
                  onClick={() => act('end', { index, id: e.id, target: self, casting: e.casting })}
                >
                  End effect
                </button>
              )}
            {e.id === 'protection' && canMaintain(a) && (
              <button type="button" onClick={() => act('sustain', { id: e.id })}>
                Maintain Protection · 1 action · +1 until next action
              </button>
            )}
          </div>
        </section>
      ))}
      {!combat &&
        (effectsOf(a).some((x) => x.seconds) || s?.anchors.some((x) => !x.permanent)) &&
        (gm || !s || s.damage < 4 || !s.anchors.some((x) => !x.permanent)) && (
          <div className="bc-line">
            Elapsed{s?.anchors.some((x) => !x.permanent) ? ' · effects and anchors ' : ' '}
            {['1 round', '1 minute', '1 hour', '1 day'].map((x, i) => (
              <button
                key={x}
                type="button"
                onClick={() => act('expire', { amount: [5, 60, 3600, 86400][i] })}
              >
                {x}
              </button>
            ))}
          </div>
        )}
      {s?.focus.id && (
        <div className="bc-line">
          {canMaintain(s) && (
            <button type="button" onClick={() => act('sustain')}>
              Maintain {s.focus.id} · 1 action
            </button>
          )}
          {s.focus.id === 'necromancy' && gm && (
            <button type="button" onClick={() => act('prophecy')}>
              Secret answer · GM only · {remainingQuestions(s)} left
            </button>
          )}
          {s.focus.id === 'finding' && (
            <>
              <select value={study} onChange={(e) => select(e.target.value)}>
                {choices(['both', 'alertness', 'insight'])}
              </select>
              {adjustment('finding')}
              {testRisk}
              <button type="button" onClick={() => act('finding', { skill: study })}>
                Trace
              </button>
              <button type="button" onClick={() => act('finding', { skill: study, amount: 1 })}>
                Years old · Snag
              </button>
            </>
          )}
        </div>
      )}
      {s && gifted(s) && !s.severed && id && (
        <details>
          <summary>Study a spell</summary>
          <div className="bc-line">
            <label>
              Eligible spells
              <select value={id} onChange={(e) => setPick(e.target.value)}>
                {available.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Source
              <select value={method} onChange={(e) => methodSet(e.target.value)}>
                {['Tutor', 'Grimoire', 'Both', 'Experiment'].map((source) => (
                  <option
                    key={source}
                    value={source}
                    disabled={
                      !!reading && ['Both', 'Grimoire'].includes(source) && !(gm && exception)
                    }
                  >
                    {source}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {reading && <small>{reading} Tutor and experimentation remain available.</small>}
          {reading && gm && (
            <label className="bc-check">
              <input
                type="checkbox"
                checked={exception}
                onChange={(e) => allowReading(e.target.checked)}
              />
              GM exception · allow grimoire for this attempt
            </label>
          )}
          {!blockedStudy && (
            <>
              <small>
                Lower of Lore and Power · {learning(s, id, method, gm && exception).skill} · 1
                stress. Both sources give an Edge against Snags.
              </small>
              {adjustment('study')}
              <button
                type="button"
                disabled={combat || s.stress >= 2}
                onClick={() => {
                  act('study', {
                    id,
                    value: method,
                    studyException: !!reading && gm && exception && usesBook,
                  })
                  allowReading(false)
                }}
              >
                After {learning(s, id, method, gm && exception).duration} · test to learn
              </button>
            </>
          )}
        </details>
      )}
      {gm && s && gifted(s) && v.combat && (
        <details>
          <summary>GM · psychic senses</summary>
          <small>
            Check barriers, line of sight and subtle signs. Psychic senses cannot aim an attack.
            Projection reaches ten times further by day and a hundred times further at night.
          </small>
          {Object.keys(r.names)
            .filter((k) => k !== self)
            .map((k) => {
              const x = r.pc[k] ?? r.npc[k],
                d = v.distances[self + ':' + k]
              const wizard =
                (r.pc[k] ? gifted(r.pc[k]) : r.npc[k].slots?.some(Boolean)) &&
                !x.veiled &&
                !x.severed
              const spells = effectsOf(x).filter((e) => !e.muted)
              return (
                <small key={k}>
                  {r.names[k]} · {d} yd ·{' '}
                  {wizard
                    ? 'Magnitude ' +
                      x.magnitude +
                      ' within ' +
                      magnitudeSense(s.magnitude, x.magnitude ?? 0)
                    : 'Mundane'}{' '}
                  ·{' '}
                  {effectsOf(x).some((e) => e.id === 'obscurement')
                    ? 'Obscured from Sense'
                    : spells.map((e) => e.name + ' (' + e.power + ')').join(', ') ||
                      'No visible spells'}
                </small>
              )
            })}
        </details>
      )}
      {s && gifted(s) && (
        <details open={s.guilt || !!s.spirit || undefined}>
          <summary>
            Power, guilt & spirits {s.guilt ? ' · guilt due' : ''} {s.spirit}
          </summary>
          <small>
            Psychic range against Magnitudes 0–IV ·{' '}
            {[0, 1, 2, 3, 4].map((n) => magnitudeSense(s.magnitude, n)).join(' / ')}. Resilience{' '}
            {s.resilience} of {s.magnitude} marked.
          </small>
          <div className="bc-line">
            {adjustment('spirit')}
            {testRisk}
          </div>
          <div className="bc-line">
            <button type="button" disabled={a.severed} onClick={() => act('veil')}>
              {a.severed ? 'Severed' : a.veiled ? 'Regain power' : 'Set aside power'}
            </button>
            <small>Guilt · Power against Misery</small>
            {[0, 1, 2, 3].map((amount) => (
              <button type="button" key={amount} onClick={() => act('guilt', { amount })}>
                Guilt {amount ? '−' + amount : ''}
              </button>
            ))}
          </div>
          <div className="bc-line">
            {victim}
            {powerChoice}
            {s.focus.id === 'abjuration' &&
              ['spirit', 'host'].map((value) => (
                <button
                  type="button"
                  key={value}
                  onClick={() => act('abjure', { amount: power, value })}
                >
                  Abjure · {value}
                </button>
              ))}
            {s.focus.id === 'psychic-projection' && (
              <button type="button" onClick={() => act('resist', { amount: power })}>
                Resist spirit
              </button>
            )}
          </div>
          {gm && (
            <div className="bc-line">
              {['Attacking', 'Feeding', 'Possession', ''].map((value) => (
                <button type="button" key={value} onClick={() => act('spirit', { value })}>
                  {value || 'Freed'}
                </button>
              ))}
            </div>
          )}
          {s.spirit === 'Feeding' && (
            <button type="button" onClick={() => act('feed')}>
              One day · drain 2d10
            </button>
          )}
          {!s.spirit && !!(s.drainedPower + s.drainedStrength) && (
            <button type="button" onClick={() => act('recover')}>
              One day · recover ratings
            </button>
          )}
          {gm && (
            <>
              <label className="bc-check">
                <input type="checkbox" checked={confirm} onChange={() => confirmSet(!confirm)} />
                True name spoken · permanent loss of magic
              </label>
              <button
                type="button"
                disabled={!confirm || self === target}
                onClick={() => act('sever', { value: 'confirmed' })}
              >
                Sever {r.names[target]}’s power
              </button>
            </>
          )}
        </details>
      )}
      {gm && (
        <details>
          <summary>
            GM · {a.field} field · Magnitude {a.magnitude}
          </summary>
          <div className="bc-line">
            <label>
              Field
              <select value={field} onChange={(e) => setField(e.target.value)}>
                {choices(mysticFields)}
              </select>
            </label>
            <label>
              Magnitude
              <select value={level} onChange={(e) => setLevel(+e.target.value)}>
                {choices(['0', '1', '2', '3', '4'])}
              </select>
            </label>
            <button type="button" onClick={() => act('field', { amount: level, value: field })}>
              Apply
            </button>
          </div>
          <small>
            A dead field ends spells and preparations. An unstable field costs one point. Spend two
            extra augmentations after an odd kept control roll.
          </small>
        </details>
      )}
    </fieldset>
  )
}
export function NPCMagic({
  v,
  disabled,
  error,
}: {
  v: ArcaneView
  disabled: boolean
  error: (e: unknown) => void
}) {
  const n = v.r.npc[v.self],
    [busy, setBusy] = useState(false),
    [list, edit] = useState(n.slots ?? []),
    [slot, setSlot] = useState(0),
    [c, set] = useState(basic)
  const slots = Array.from({ length: 4 + (n.magnitude ?? 0) }, (_, i) => list[i] || '')
  const send = async (m: Cast) => {
    if (busy) return
    setBusy(true)
    try {
      await v.run(m)
      set(basic)
    } catch (e) {
      error(e)
    } finally {
      setBusy(false)
    }
  }
  const spell = n.slots?.[slot]
  const p = spell && slot < slots.length ? npcPlan(n, slot, c) : null
  return (
    <>
      <Arcana v={v} send={send} disabled={disabled || busy} />
      {v.gm && (
        <details className="bc-arcana">
          <summary>NPC sorcery · {n.usedSlots?.length || 0} used</summary>
          <fieldset className="bc-arcana" disabled={disabled || busy}>
            {slots.map((id, i) => (
              <div className="bc-line" key={i}>
                <label>
                  {npcBudget(n, i).ready ? 'Ready' : 'Strenuous'} · {npcBudget(n, i).points} points
                  <select
                    value={id}
                    onChange={(e) => edit(slots.map((x, j) => (j === i ? e.target.value : x)))}
                  >
                    <option value="">Empty</option>
                    {spells.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  disabled={!n.slots?.[i] || n.usedSlots?.includes(i)}
                  onClick={() => {
                    setSlot(i)
                    set(basic)
                  }}
                >
                  Plan
                </button>
                <button
                  type="button"
                  disabled={!n.slots?.[i] || n.usedSlots?.includes(i)}
                  onClick={() => send({ action: 'forfeit', index: i, choices: basic, id })}
                >
                  Forfeit
                </button>
              </div>
            ))}
            <div className="bc-line">
              <button
                type="button"
                onClick={() => {
                  set(basic)
                  send({ action: 'slots', id: '', choices: basic, slots })
                }}
              >
                Save daily spells
              </button>
              <button
                type="button"
                disabled={v.combat}
                onClick={() => send({ action: 'refill', id: '', choices: basic })}
              >
                New day
              </button>
            </div>
            {p && (
              <>
                <h3>
                  {p.sp.name} · {p.used} / {p.points} · {p.casting}
                </h3>
                <Targeting
                  v={v}
                  p={p}
                  c={c}
                  change={(x) => set({ ...c, ...x })}
                  disabled={disabled}
                />
                {Object.entries(p.fields)
                  .filter(([k]) => k !== 'exempt')
                  .map(([key, x]) => (
                    <label key={key}>
                      {x.label}
                      <select
                        value={c.spend[key] ?? 0}
                        onChange={(e) =>
                          set({ ...c, spend: { ...c.spend, [key]: +e.target.value } })
                        }
                      >
                        {x.options.map((opt, i) => (
                          <option value={i} key={i}>
                            {opt.value} · {opt.cost}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                {focusRituals.includes(p.base) && (
                  <label>
                    Forfeit for stress
                    <select
                      value={c.sacrificeSlot ?? -1}
                      onChange={(e) => set({ ...c, sacrificeSlot: +e.target.value })}
                    >
                      <option value="-1">Choose a slot</option>
                      {slots.map((x, j) => (
                        <option
                          key={j}
                          value={j}
                          disabled={!x || j === slot || n.usedSlots?.includes(j)}
                        >
                          {x}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button
                  type="button"
                  className="bc-primary"
                  disabled={
                    p.used !== p.points || n.usedSlots?.includes(slot) || (v.combat && !p.ready)
                  }
                  onClick={() => send({ action: 'cast', id: p.sp.id, choices: c, index: slot })}
                >
                  Cast {p.sp.name}
                </button>
              </>
            )}
          </fieldset>
        </details>
      )}
    </>
  )
}
