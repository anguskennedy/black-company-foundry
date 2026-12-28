import { RollRuling } from './roll-ruling'
import {
  CarePanel,
  FieldPanel,
  Session,
  Supplies,
  TraumaPanel,
  type Campaign,
  type PanelProps,
} from './campaign-sheet'
import { forceRange, sick } from './arcana'
import { strengthLocked, count, featsOf, flawsOf, spellsOf } from './service'
import { nextDay } from './campaign'
import { armourNote, armourFor, wornName, wornId, wornArmour } from './equipment'
import { inventory } from './service'
import { useState, type ReactNode } from 'react'
import {
  Dices,
  Sword,
  Crosshair,
  Hand,
  Shield,
  Stethoscope,
  HeartPulse,
  ChevronRight,
  Minus,
  Plus,
  ShieldCheck,
} from 'lucide-react'
import { trait, techniques, circumstances, reliefFlaws, relief } from './traits'
import { usableArms, sheetPlan, type TestOptions } from './play'
import { Arcana } from './magic-panel'
import { gifted, type ArcaneView } from './weave'
import { SectionLinks } from './section-links'
import { Spellbook } from './spellbook'
import { concentrating, type Request, type Patch } from './sorcery'
import { cap, skills } from '../src/rules/tables'
import {
  actions,
  able,
  activeInjuries,
  dyingComplete,
  blocked,
  rollOptions,
  conditions,
  damage,
  diceCount,
  harmAdvice,
  incoming,
  locations,
  modes,
  stressAdvice,
  stresses,
  testBlock,
  type Live,
  type Test,
  type Mode,
} from './play'

type Props = {
  name: string
  privateRecord?: () => void
  live: Live
  editable: boolean
  update: (
    patch: Patch,
    hit?: { severity: number; piercing: boolean; die?: number; bypass?: boolean },
  ) => Promise<void>
  combat?: boolean
  openEncounter?: () => Promise<void>
  openSpells?: boolean
  arcane?: ArcaneView
  campaign?: Campaign
  roll: (action: string, mode: Mode, opts?: TestOptions) => Promise<void>
  magic: (request: Request) => Promise<boolean>
  error: (err: unknown) => void
}

function Heading({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <div className="bc-heading">
      <h3>{children}</h3>
      {note && <small>{note}</small>}
    </div>
  )
}

function Track({
  canReduce = true,
  label,
  value,
  values,
  set,
  disabled,
}: {
  label: string
  value: number
  values: string[]
  set: (n: number) => void
  canReduce?: boolean
  disabled: boolean
}) {
  return (
    <div className="bc-track">
      <div>
        <span>{label}</span>
        <b>{values[value]}</b>
      </div>
      <button
        type="button"
        disabled={disabled || !value || !canReduce}
        aria-label={'Reduce ' + label}
        onClick={() => set(value - 1)}
      >
        <Minus />
      </button>
      <div className="bc-pips" aria-hidden="true">
        {values.slice(1).map((v, i) => (
          <i key={v} className={i < value ? 'filled' : ''} />
        ))}
      </div>
      <button
        type="button"
        disabled={disabled || value === values.length - 1}
        aria-label={'Increase ' + label}
        onClick={() => set(value + 1)}
      >
        <Plus />
      </button>
    </div>
  )
}

function EditField({
  max = 99,
  value,
  label,
  save,
  disabled,
}: {
  max?: number
  value: number | string
  label: string
  save: (next: number | string) => void
  disabled: boolean
}) {
  const numeric = typeof value === 'number'
  const props = {
    'aria-label': label,
    defaultValue: value,
    disabled,
    onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const next = e.currentTarget.value
      if (numeric && (!Number.isInteger(+next) || +next < 1 || +next > max)) {
        e.currentTarget.value = String(value)
      } else if (next !== String(value)) save(numeric ? +next : next)
    },
  }
  return numeric ? (
    <input type="number" min={1} max={max} {...props} />
  ) : (
    <textarea rows={3} maxLength={3000} {...props} />
  )
}

export function CompanySheet({
  name,
  privateRecord,
  live: s,
  editable,
  update,
  roll,
  magic,
  error,
  campaign,
  arcane,
  openSpells,
  combat = false,
  openEncounter,
}: Props) {
  const r = { ...s.enlistment, feats: featsOf(s), flaws: flawsOf(s), spells: spellsOf(s) }
  const [page, setPage] = useState(openSpells ? 'Spells' : 'In play')
  const [wasRequested, request] = useState(!!openSpells)
  if (!!openSpells !== wasRequested) {
    request(!!openSpells)
    if (openSpells) setPage('Spells')
  }
  const { checks, attacks, specials } = actions(s)
  const [pick, setPick] = useState(
    attacks.find((t) => r.items.some((i) => i.equipped && i.id === t.weapon?.id))?.id ??
      attacks[0].id,
  )
  const [manual, setManual] = useState<Mode | null>(null)
  const [busy, setBusy] = useState(false)
  const [hit, setHit] = useState(3)
  const [odd, setOdd] = useState(false)
  const [pierce, setPierce] = useState(false)
  const [bypass, ignoreArmour] = useState(false)
  const disabled = !editable || busy
  const perform = async (fn: () => Promise<void>) => {
    if (disabled) return
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      error(e)
    } finally {
      setBusy(false)
    }
  }
  const save = (data: Patch) => perform(() => update(data))
  const panel: PanelProps = {
    self: 'self',
    gm: false,
    party: { self: { s, name, combat, owned: editable } },
    ...campaign,
    s,
    save,
    error,
    disabled: disabled || !campaign,
    run: async (request) => {
      if (campaign) await perform(() => campaign.run(request))
    },
  }
  const change = (field: string, value: number | boolean | string | string[]) =>
    save({ [field]: value })
  const [context, setContext] = useState<string[]>([])
  const [ruling, setRuling] = useState<number>()
  const [confirmedReach, confirmReach] = useState(0)
  const [feat, setFeat] = useState('')
  const choose = (t: Test) => {
    setRuling(undefined)
    confirmReach(0)
    setContext([])
    setFeat('')
    setPick(t.id)
    setManual(null)
  }
  const base = [...checks, ...attacks, ...specials].find((t) => t.id === pick) ?? attacks[0]
  const options = techniques(s, base, false)
  const situations = circumstances(s, base)
  const reach = forceRange(s, base.weapon?.ammunition?.id)
  const selection = {
    ruling: campaign?.gm ? ruling : undefined,
    forceInRange: reach > 0 && confirmedReach === reach,
    combat: combat || !!base.weapon || base.id === 'dodge',
    feat: options.includes(feat) ? feat : '',
    context: context.filter((k) => situations.some((x) => x.name === k)),
  }
  const {
    test: chosen,
    plus,
    minus: causes,
    mode: auto,
    net,
    fixed,
  } = sheetPlan(s, base, selection)
  const legal = rollOptions(s, net, fixed)
  const mode = manual && legal.includes(manual) ? manual : auto
  const toggle = (field: string, label: string, on: boolean, lock = false) => (
    <label key={field} className="bc-check">
      <input
        type="checkbox"
        aria-label={label}
        checked={on}
        disabled={disabled || lock}
        onChange={() => change(field, !on)}
      />
      {label}
    </label>
  )
  const act = (t: Test) => {
    const Icon =
      t.id === 'dodge'
        ? Shield
        : t.id === 'surgery'
          ? Stethoscope
          : t.id === 'dying'
            ? HeartPulse
            : t.ranged
              ? Crosshair
              : t.id === 'weapon-unarmed'
                ? Hand
                : Sword
    return (
      <button
        key={t.id}
        type="button"
        className="bc-action"
        aria-pressed={chosen.id === t.id}
        onClick={() => choose(t)}
      >
        <Icon />
        <div>
          <b>{t.name}</b>
          <small>
            {t.weapon ? t.weapon.damage + ' · ' + t.weapon.critical + ' on critical' : t.detail}
          </small>
        </div>
        <strong>{t.rating}%</strong>
      </button>
    )
  }
  const die = odd ? 1 : 2
  const wound = incoming(s, hit, pierce, die, bypass)
  const armour = wornArmour(s)
  const completed = dyingComplete(s)
  const reason = testBlock(s, chosen, mode, net)
  const testLocked = disabled || !!reason
  const active = activeInjuries(s)
  const previous = [...(s.injuryHistory ?? []), ...(s.damage < 3 ? s.injuries : [])]
  const portrait = [r.rank, r.platoon, r.assignment, r.background].filter(Boolean).join(' · ')
  const advice = {
    normal: 'One percentile roll.',
    edge: 'Keep better. Risk 1 stress on failure.',
    free: 'Keep better. No stress cost.',
    snag: 'Keep worse. Three or more Snags cannot be bought off.',
    pay: 'Take 1 stress to ignore one or two Snags.',
  }
  return (
    <div className="bc-paper">
      <div className="bc-head">
        <div className="bc-identity">
          <span className="bc-crest" aria-hidden="true" />
          <div>
            <span className="bc-kicker">The Black Company</span>
            <h2>{name}</h2>
            <span>{portrait}</span>
            <small>
              {r.site} · {r.service} years’ service
            </small>
          </div>
        </div>
        <div className="bc-tracks">
          <Track
            label="Stress"
            canReduce={!sick(s)}
            value={s.stress}
            values={stresses}
            disabled={disabled}
            set={(n) => change('stress', n)}
          />
          <Track
            label="Damage"
            value={s.damage}
            values={damage}
            disabled={disabled}
            set={(n) => change('damage', n)}
          />
        </div>
      </div>
      <nav aria-label="Sheet sections">
        {[
          'In play',
          'Wounds',
          'Care',
          'Trauma',
          'Group',
          'Kit',
          ...(r.spells.length || gifted(s) || arcane?.gm || s.effects.length || s.focus.id
            ? ['Spells']
            : []),
          'Session',
          'Record',
        ].map((p) => (
          <button type="button" key={p} aria-pressed={p === page} onClick={() => setPage(p)}>
            {p}
          </button>
        ))}
        {!editable && <small>Read only</small>}
      </nav>
      {page === 'Spells' && !!r.spells.length && (
        <SectionLinks
          name="Spell shortcuts"
          links={{
            ...(arcane ? { Magic: 'magic' } : {}),
            Grimoire: 'grimoire',
            Target: 'casting',
            Augment: 'augment',
            Summary: 'formula',
          }}
        />
      )}
      <div key={page} className="bc-scroll">
        {page === 'Spells' && arcane && (
          <Arcana v={arcane} send={(m) => perform(() => arcane.run(m))} disabled={disabled} />
        )}
        {page === 'Group' && <FieldPanel p={panel} kind="group" />}
        {page === 'Trauma' && <TraumaPanel {...panel} />}
        {page === 'Care' && <CarePanel {...panel} />}
        {page === 'Session' && <Session {...panel} />}
        {s.unconscious && page !== 'Wounds' && (
          <div className="bc-warning">
            Unconscious · Clear Unconscious under Wounds when the soldier wakes.
          </div>
        )}
        {page === 'In play' && (
          <>
            {(s.scarPending || s.recovery || s.panic || s.review.length > 0) && (
              <div className="bc-line bc-warning">
                {s.scarPending && (
                  <button type="button" onClick={() => setPage('Care')}>
                    Resolve lasting injury
                  </button>
                )}
                {(s.recovery || s.panic) && (
                  <button type="button" onClick={() => setPage('Trauma')}>
                    Resolve trauma
                  </button>
                )}
                {s.review.length > 0 && (
                  <button type="button" onClick={() => setPage('Session')}>
                    Review advancement
                  </button>
                )}
              </div>
            )}
            {(s.focus.id || s.prepared.length > 0) && (
              <div className="bc-warning">
                {s.focus.id && (
                  <>
                    Concentrating on {concentrating(s)?.name}. Attacking, dodging or taking damage
                    ends it.{' '}
                  </>
                )}
                {s.prepared.length > 0 && (
                  <>
                    Prepared ·{' '}
                    {r.spells
                      .filter((sp) => s.prepared.some((p) => p.id === sp.id))
                      .map((sp) => sp.name)
                      .join(', ')}
                  </>
                )}
              </div>
            )}
            {s.damage ||
            s.stress >= 2 ||
            active.length ||
            sick(s) ||
            conditions.some((c) => s.conditions[c]) ? (
              <div className="bc-warning">
                {[
                  s.damage ? harmAdvice[s.damage] : '',
                  s.stress >= 2 ? stressAdvice[s.stress] : '',
                  ...active,
                  sick(s) && !s.conditions.Sick ? 'Sick from Affliction' : '',
                  ...conditions.filter((c) => s.conditions[c]),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            ) : null}
            <div className="bc-halves">
              <div>
                <Heading note={blocked(s) ? 'Advancement blocked' : '□ Advancement'}>
                  Skills
                </Heading>
                <div className="bc-grid">
                  {checks.slice(0, 12).map((t) => {
                    if (t.skill === 'luck') return null
                    const marked = s.skills[t.skill].advancement
                    return (
                      <div key={t.id} className="bc-skill">
                        <button
                          type="button"
                          aria-pressed={chosen.id === t.id}
                          onClick={() => choose(t)}
                        >
                          {t.name}
                          <strong>{t.rating}%</strong>
                        </button>
                        <input
                          type="checkbox"
                          checked={marked}
                          aria-label={'Mark ' + t.name + ' for advancement'}
                          disabled={
                            disabled ||
                            s.review.some((e) => e.skill === t.skill) ||
                            (blocked(s) && !marked)
                          }
                          onChange={() => change('skills.' + t.skill + '.advancement', !marked)}
                        />
                      </div>
                    )
                  })}
                </div>
                <button
                  type="button"
                  className="bc-luck"
                  aria-pressed={chosen.id === 'luck'}
                  onClick={() => choose(checks[12])}
                >
                  <Dices />
                  Luck <strong>50%</strong>
                  <small>Fixed · No advancement</small>
                </button>
              </div>
              <div>
                <Heading note={wornName(s)}>Actions</Heading>
                {[
                  ...attacks,
                  ...specials.filter((t) => !['surgery', 'stitches'].includes(t.id)),
                ].map(act)}
                <button type="button" className="bc-action" onClick={() => setPage('Care')}>
                  <Stethoscope />
                  Treat a patient <ChevronRight />
                </button>
              </div>
            </div>
            {(s.dailyUses?.length ?? 0) > 0 && (
              <div className="bc-line">
                Used today · {s.dailyUses.join(', ')}{' '}
                <button
                  type="button"
                  disabled={disabled || s.damage >= 4}
                  onClick={() => save(nextDay(s))}
                >
                  New day
                </button>
              </div>
            )}
            <div className="bc-traits">
              {[...r.feats, ...r.flaws].map((t, i) => (
                <div key={i}>
                  <b>{[t.name, ...t.choices].join(' · ')}</b> {t.effect}
                  {reliefFlaws.includes(t.name) && (
                    <button
                      type="button"
                      disabled={disabled || sick(s) || s.stress <= s.stressFloor || s.stress >= 5}
                      onClick={() => save(relief(s, t.name))}
                    >
                      Trigger met · relieve 1 stress
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
        {page === 'Wounds' && (
          <div className="bc-flow">
            <section>
              <Heading note={armour ? wornName(s) + ' · ' + armourNote(armour.id) : 'Unarmoured'}>
                Incoming hit
              </Heading>
              <div className="bc-line">
                <select
                  aria-label="Hit before armour"
                  value={hit}
                  onChange={(e) => setHit(+e.target.value)}
                >
                  {damage.slice(1).map((n, i) => (
                    <option key={n} value={i + 1}>
                      {n}
                    </option>
                  ))}
                </select>
                <label className="bc-check">
                  <input
                    type="checkbox"
                    checked={pierce}
                    onChange={() => {
                      ignoreArmour(false)
                      setPierce(!pierce)
                    }}
                  />
                  Piercing
                </label>
                {armour && (
                  <label className="bc-check">
                    <input
                      type="checkbox"
                      checked={bypass}
                      onChange={() => {
                        setPierce(false)
                        ignoreArmour(!bypass)
                      }}
                    />
                    Ignore armour
                  </label>
                )}
                {armour?.id === 'light-armour' && !pierce && !bypass && (
                  <label className="bc-check">
                    <input
                      type="checkbox"
                      checked={odd}
                      onChange={(e) => setOdd(e.target.checked)}
                    />{' '}
                    Odd roll
                  </label>
                )}
                <ChevronRight />
                <strong>{damage[wound.next]}</strong>
                <button
                  type="button"
                  className="bc-primary"
                  disabled={
                    disabled ||
                    !wound.after ||
                    s.damage === 5 ||
                    (!Object.keys(wound.changes).length && !s.focus.id)
                  }
                  onClick={() =>
                    perform(() => update({}, { severity: hit, piercing: pierce, die, bypass }))
                  }
                >
                  Apply hit
                </button>
              </div>
              <small>
                {s.focus.id && wound.after > 0 ? 'Breaks concentration. ' : ''}
                {s.prepared.length > 0 && wound.next === 5 && s.damage < 5
                  ? 'Loses prepared spells. '
                  : ''}
                {wound.changes.stress !== undefined ? 'Adds 1 stress. ' : ''}
                {wound.changes.infection ? 'Marks Infection and clears Treated. ' : ''}
                {!wound.changes.infection && wound.changes.treated === false
                  ? 'Clears Treated. '
                  : ''}
                {wound.after
                  ? damage[wound.after] +
                    ' after armour. ' +
                    (wound.next !== s.damage ? harmAdvice[wound.next] : 'Damage level unchanged.')
                  : 'Armour stops the hit.'}
              </small>
            </section>
            <div className="bc-halves">
              <section>
                <Heading note={damage[s.damage]}>Treatment</Heading>
                <button type="button" onClick={() => setPage('Care')}>
                  {s.scarPending ? 'Resolve lasting flaw' : 'Treatment and recovery'}{' '}
                  <ChevronRight />
                </button>
                <div className="bc-line">
                  {toggle('infection', 'Infection', s.infection)}
                  {toggle('treated', 'Treated', s.treated)}
                  {toggle('unconscious', 'Unconscious', s.unconscious)}
                </div>
                <small>
                  Mark Treated on the first attempt. Successful first aid within an hour clears
                  Infection.
                </small>
                <small>
                  First aid does not wake a soldier. Marking a head injury causes unconsciousness
                  and clears held spells.
                </small>
              </section>
              <section>
                <Heading>Conditions</Heading>
                <div className="bc-line">
                  {conditions.map((c) => toggle('conditions.' + c, c, s.conditions[c]))}
                  {s.effects.some((e) => e.id === 'affliction') && (
                    <small>
                      Affliction also makes you Sick until it ends. The box tracks separate illness.
                    </small>
                  )}
                </div>
              </section>
            </div>
            <section>
              <Heading note={s.damage < 3 ? 'Active from Maimed' : 'Last digit of the roll'}>
                Injuries
              </Heading>
              <div className="bc-line">
                {locations.map((loc, i) => (
                  <label key={loc} className="bc-check">
                    <input
                      type="checkbox"
                      checked={active.includes(loc)}
                      disabled={disabled || s.damage < 3}
                      onChange={() =>
                        change(
                          'injuries',
                          s.injuries.includes(loc)
                            ? s.injuries.filter((l) => l !== loc)
                            : [...s.injuries, loc],
                        )
                      }
                    />
                    {['1', '2', '3–4', '5–6', '7', '8', '9–0'][i]} {loc}
                  </label>
                ))}
              </div>
              {previous.length > 0 && <small>Previous injuries · {previous.join(', ')}</small>}
            </section>
            <section>
              <Heading note="Luck · Criticals count twice">Dying</Heading>
              <div className="bc-halves">
                <Track
                  label="Successes"
                  values={['0', '1', '2', '3']}
                  value={s.dyingSuccess}
                  disabled={disabled}
                  set={(n) => change('dyingSuccess', n)}
                />
                <Track
                  label="Failures"
                  values={['0', '1', '2', '3']}
                  value={s.dyingFailure}
                  disabled={disabled}
                  set={(n) => change('dyingFailure', n)}
                />
              </div>
              {s.damage === 4 &&
                (completed ? (
                  <button
                    className="bc-primary"
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      save(
                        s.dyingFailure === 3
                          ? { damage: 5 }
                          : { damage: 3, scarPending: true, dyingFailure: 0, dyingSuccess: 0 },
                      )
                    }
                  >
                    {s.dyingFailure === 3
                      ? 'Mark Slain'
                      : 'Return to Maimed · resolve flaw in Care'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="bc-primary"
                    onClick={() => {
                      choose(specials[0])
                      setPage('In play')
                    }}
                  >
                    Select Stay alive
                  </button>
                ))}
            </section>
            <section>
              <Heading note={stresses[s.stress]}>Stress</Heading>
              <p>{stressAdvice[s.stress]}</p>
            </section>
          </div>
        )}
        {page === 'Kit' && (
          <div className="bc-flow">
            <section>
              <Heading>Protection</Heading>
              <div className="bc-line">
                <ShieldCheck />
                <label className="bc-line">
                  Worn armour
                  <select
                    value={s.worn ? wornId(s) : ''}
                    disabled={disabled}
                    onChange={(e) => save({ worn: !!e.target.value, armourId: e.target.value })}
                  >
                    <option value="">Unarmoured</option>
                    {inventory(s)
                      .filter((x) => x.quantity && armourFor(x.id))
                      .map((x) => (
                        <option value={x.id} key={x.id}>
                          {x.name}
                        </option>
                      ))}
                  </select>
                </label>
                {(s.shield || !!count(s, 'shield')) &&
                  toggle(
                    'shield',
                    'Ready shield',
                    s.shield,
                    !count(s, 'shield') || ((!!trait(s, 'One Arm') || !usableArms(s)) && !s.shield),
                  )}
              </div>
              {armour && <small>{armourNote(armour.id)}</small>}
              {s.shield && (
                <small>
                  {usableArms(s) === 0
                    ? 'Both arms are unavailable. No shield Edge.'
                    : usableArms(s) === 1
                      ? 'Your remaining hand holds the shield. Stow it to use a weapon.'
                      : 'Edge in melee and against attacks when able to use the shield. Requires a free hand.'}
                </small>
              )}
            </section>
            <Supplies {...panel} />
          </div>
        )}
        {page === 'Spells' && !!r.spells.length && (
          <Spellbook
            key={r.spells.map((x) => x.id).join(',')}
            v={arcane}
            send={(m, done) =>
              perform(async () => {
                if (arcane) {
                  await arcane.run(m)
                  done()
                }
              })
            }
            s={s}
            disabled={disabled || !able(s)}
            save={save}
            run={(request, done) =>
              perform(async () => {
                if (await magic(request)) done()
              })
            }
          />
        )}
        {page === 'Record' && (
          <div className="bc-flow">
            <section>
              {privateRecord && <button type="button" onClick={privateRecord}>Private record</button>}
              <Heading note={'Age ' + r.age}>Service</Heading>
              <p>
                {[
                  r.background,
                  r.veteran !== r.background ? r.veteran : '',
                  r.assignment,
                  ...r.languages,
                  ...s.languages,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <p>{r.highlight.story}</p>
              <p>
                {r.motivation} · Complaint about {r.complaint.toLowerCase()}
              </p>
              {[r.appearance, r.scars, r.friends, r.enemies, r.publicNotes].map((text, i) =>
                text ? (
                  <p key={i}>
                    <b>{['Appearance', 'Scars', 'Friends', 'Enemies', 'Notes'][i]}</b> {text}
                  </p>
                ) : null,
              )}
            </section>
            <section>
              <Heading note="Shared with anyone who can read this sheet">Field notes</Heading>
              <EditField
                key={s.notes}
                value={s.notes}
                label="Field notes"
                save={(v) => change('notes', v)}
                disabled={disabled}
              />
            </section>
            <section>
              <Heading note="Edit ratings after advancement">Skills</Heading>
              <div className="bc-grid">
                {skills.map((k) => (
                  <label key={k} className="bc-row">
                    {cap(k)}
                    {s.skills[k].advancement ? ' ✓' : ''}
                    <EditField
                      key={s.skills[k].rating}
                      max={k === 'strength' && strengthLocked(s) ? s.skills[k].rating : 99}
                      label={'Rating for ' + cap(k)}
                      value={s.skills[k].rating}
                      disabled={disabled || s.review.some((e) => e.skill === k)}
                      save={(v) => change('skills.' + k + '.rating', v)}
                    />
                  </label>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
      {page === 'In play' && (
        <div className="bc-tray">
          {(situations.length > 0 || options.length > 0 || reach > 0) && (
            <div className="bc-line bc-context">
              {reach > 0 && (
                <label className="bc-check">
                  <input
                    type="checkbox"
                    checked={selection.forceInRange}
                    onChange={(e) => {
                      setManual(null)
                      confirmReach(e.target.checked ? reach : 0)
                    }}
                  />
                  Force · Target within {reach} yd (Edge)
                </label>
              )}
              {situations.map((x) => (
                <label className="bc-check" key={x.name}>
                  <input
                    type="checkbox"
                    checked={selection.context.includes(x.name)}
                    onChange={() => {
                      setManual(null)
                      setContext(
                        context.includes(x.name)
                          ? context.filter((k) => k !== x.name)
                          : [...context, x.name],
                      )
                    }}
                  />
                  {x.name} · {x.label} ({x.value > 0 ? 'Edge' : 'Snag'})
                </label>
              ))}
              {options.map((name) => (
                <label className="bc-check" key={name}>
                  <input
                    type="checkbox"
                    checked={feat === name}
                    disabled={s.stress >= 4 && feat !== name}
                    onChange={() => {
                      setManual(null)
                      setFeat(feat === name ? '' : name)
                    }}
                  />
                  {name} · {name === 'Heft' ? '+1 damage' : trait(s, name)?.choices.join(' · ')}
                </label>
              ))}
            </div>
          )}
          <div className="bc-line">
            <div className="bc-target">
              <b>
                {chosen.name} · {chosen.rating}%
              </b>
              <small>
                {[chosen.name !== cap(chosen.skill) ? cap(chosen.skill) : '', chosen.detail]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            </div>
            {combat && chosen.weapon ? (
              <button
                className="bc-primary"
                type="button"
                disabled={disabled || !openEncounter}
                onClick={() => openEncounter && perform(openEncounter)}
              >
                Attack on encounter board
              </button>
            ) : (
              <>
                <div className="bc-modes">
                  {legal.map((m) => (
                    <button
                      type="button"
                      key={m}
                      aria-pressed={m === mode}
                      onClick={() => setManual(m)}
                    >
                      {modes[m]}
                    </button>
                  ))}
                </div>
                <button
                  className="bc-primary"
                  type="button"
                  disabled={testLocked}
                  onClick={() =>
                    perform(async () => {
                      await roll(chosen.id, mode, selection)
                      setRuling(undefined)
                      confirmReach(0)
                      setManual(null)
                    })
                  }
                >
                  <Dices />
                  Roll {diceCount(mode) === 2 ? '2d100' : 'd100'}
                </button>
              </>
            )}
          </div>
          <div className="bc-line bc-advice">
            {fixed && (
              <b>
                {fixed} · {chosen.take ? 'take' : 'risk'} 1 stress
              </b>
            )}
            {plus.length > 0 && <b>Edge from {plus.join(', ')}</b>}
            {causes.length > 0 && <b>Snag from {causes.join(', ')}</b>}
            {campaign?.gm && (
              <RollRuling
                value={ruling}
                change={(n) => {
                  setRuling(n)
                  setManual(null)
                }}
              />
            )}
            <small>{reason ?? advice[mode]}</small>
            {active.includes('Head') && ['lore', 'alertness'].includes(chosen.skill) && (
              <small>Head injury prevents reading and standing watch.</small>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
