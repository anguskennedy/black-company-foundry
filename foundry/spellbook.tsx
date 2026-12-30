import { AnchorWork, Permanence, Classify } from './anchor-panel'
import { anchorReview } from './anchors'
import { RollAdjustment, RollRuling } from './roll-ruling'
import { Targeting, Exclusions } from './magic-panel'
import { itemBlock, onField, type ArcaneView, type Cast } from './weave'
import { spellsOf } from './service'
import { useState } from 'react'
import { BookOpen, Dices, Eye, Flame, FlaskConical, Sparkles } from 'lucide-react'
import { sick } from './arcana'
import { castingNote, focusRituals } from '../src/rules/spells'
import { modes, type Live } from './play'
import {
  basic,
  beginFocus,
  castingBlock,
  concentrating,
  psychicBlocked,
  scroungePlan,
  plan,
  type Action,
  type Choices,
  type Patch,
  type Request,
} from './sorcery'

type Props = {
  v?: ArcaneView
  send?: (m: Cast, done: () => void) => void
  s: Live
  disabled: boolean
  save: (patch: Patch) => void
  run: (request: Request, done: () => void) => void
}

export function Spellbook({ s, disabled, save, run, v, send }: Props) {
  const spells = spellsOf(s)
  const [id, select] = useState(spells[0].id)
  const [search, filter] = useState('')
  const [choice, set] = useState(basic)
  const [preparing, prepare] = useState(false)
  const [luck, setLuck] = useState<Pick<Choices, 'adjust' | 'mode'>>({ mode: 'auto' })
  const scrounge = scroungePlan(s, luck.mode, luck.adjust)
  const current = plan(s, id, choice, preparing)
  // A shared modifier can change while the spellbook is open.
  const c: Choices =
    choice.mode !== 'auto' && !current.options.includes(choice.mode)
      ? { ...choice, mode: 'auto' }
      : choice
  const p = c === choice ? current : plan(s, id, c, preparing)
  const { sp, fields } = p
  const active = concentrating(s)
  const spent = s.spent.includes(id)
  const held = s.prepared.find((h) => h.id === id)
  const releaseBlock = held && castingBlock(s)
  const others = s.prepared.filter((h) => h.id !== id)
  const dull = psychicBlocked(s)
  const note = castingNote(sp.name)
  const clear = () => {
    set(basic)
    prepare(false)
    setLuck({ mode: 'auto' })
  }
  const change = (values: Partial<Choices>) => set({ ...c, ...values })
  const [manual, setManual] = useState(false)
  const [user, setUser] = useState(v?.self ?? '')
  const itemUsers = v
    ? Object.keys(v.r.pc).filter((k) => onField(v, k) && !itemBlock(v.r.pc[k]))
    : []
  const selectedUser = itemUsers.includes(user) ? user : ''
  const act = (action: Action) => {
    if (v && send && !manual && action === 'end')
      return send({ action: 'stop', id: s.focus.id, choices: basic }, clear)
    if (v && send && !manual && (action === 'cast' || action === 'prepare' || action === 'release'))
      return send({ action, id, choices: c }, clear)
    run(
      {
        id,
        action,
        choices: action === 'scrounge' ? { ...basic, adjust: luck.adjust, mode: scrounge.mode } : c,
      },
      clear,
    )
  }
  const tick = (key: keyof Choices, label: string, lock = false) => (
    <label className="bc-check">
      <input
        type="checkbox"
        checked={!!c[key]}
        disabled={disabled || lock}
        onChange={() => change({ [key]: !c[key] })}
      />
      {label}
    </label>
  )
  const pick = (key: 'time' | 'helpers', title: string, options: string[]) => (
    <label>
      {title}
      <select
        value={c[key]}
        disabled={disabled}
        onChange={(e) => change({ [key]: +e.target.value })}
      >
        {options.map((name, i) => (
          <option key={i} value={i}>
            {name}
            {i ? ' +' + i : ''}
          </option>
        ))}
      </select>
    </label>
  )
  const effect = (key: string) => {
    const f = fields[key]
    if (!f) return null
    const index = c.spend[key] || 0
    const spend = (n: number) => change({ spend: { ...c.spend, [key]: n } })
    return f.options.length === 2 && f.options[1].cost === 1 ? (
      <label key={key} className="bc-check">
        <input
          type="checkbox"
          disabled={disabled}
          checked={!!index}
          onChange={() => spend(1 - index)}
        />
        {f.label} · 1
      </label>
    ) : (
      <label key={key}>
        {f.label}
        <select disabled={disabled} value={index} onChange={(e) => spend(+e.target.value)}>
          {f.options.map(({ value, cost }, i) => (
            <option key={i} value={i}>
              {value}
              {cost ? ' · ' + cost : ''}
            </option>
          ))}
        </select>
      </label>
    )
  }
  const badges = (key: string) =>
    [
      s.focus.id === key ? 'Active' : '',
      s.anchors.some((x) => x.id === key) ? 'Anchored' : '',
      s.blends.some((x) => x.id === key) ? 'Blending' : '',
      s.prepared.some((h) => h.id === key) ? 'Prepared' : '',
      s.spent.includes(key) ? 'Spent' : '',
    ]
      .filter(Boolean)
      .join(' · ')
  const query = search.trim().toLowerCase()
  const matches = spells.filter((spell) =>
    [spell.name, badges(spell.id)].some((label) => label.toLowerCase().includes(query)),
  )
  const preparedDetails = held?.details || plan(s, id).details
  return (
    <div className="bc-book">
      <aside tabIndex={-1} data-section="grimoire">
        <div className="bc-heading">
          <h3>Grimoire</h3>
          <small>{spells.length} learned</small>
        </div>
        <input
          type="search"
          aria-label="Find a spell by name or status"
          placeholder="Name or status"
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
        {!matches.length && (
          <small role="status">No matches. Clear the search to see all spells.</small>
        )}
        <div className="bc-leaves">
          {matches.map((spell) => (
            <button
              key={spell.id}
              type="button"
              className="bc-action"
              aria-pressed={spell.id === id}
              onClick={() => {
                select(spell.id)
                clear()
              }}
            >
              <div>
                {spell.name}
                {badges(spell.id) && <small>{badges(spell.id)}</small>}
              </div>
              {spell.id === id && <BookOpen />}
            </button>
          ))}
        </div>
        <section className="bc-psychic">
          <button type="button" disabled={disabled || dull} onClick={() => act('sense')}>
            <Eye /> Psychic senses
          </button>
          <small>{dull ? 'Psychic senses unavailable.' : '10 yd base · No action'}</small>
        </section>
      </aside>
      <div className="bc-casting" tabIndex={-1} data-section="casting">
        {active && (
          <section className="bc-held">
            <div className="bc-row">
              <b>Concentrating · {active.name}</b>
              <button type="button" disabled={disabled} onClick={() => act('end')}>
                End spell
              </button>
            </div>
            <small>{s.focus.details}</small>
            <small>Damage, casting and other combat actions end concentration.</small>
          </section>
        )}
        <div className="bc-heading">
          <h2>{sp.name}</h2>
          <small>
            {sp.root || 'Root spell'} · p. {sp.page}
          </small>
        </div>
        <p>{sp.effects}</p>
        {note && <small>{note}</small>}
        {v && send && (
          <>
            {v.combat && ['Charm', 'Compulsion'].includes(p.base) && (
              <p role="alert">No effect during combat.</p>
            )}
            {v.combat && !held && !['1 action', '1 round'].includes(p.casting) && (
              <p role="alert">Requires {p.casting} outside combat.</p>
            )}
            <Targeting
              v={v}
              saved={held?.formula ? JSON.parse(held.formula) : undefined}
              p={held?.formula ? plan(s, id, JSON.parse(held.formula)) : p}
              c={c}
              change={change}
              disabled={disabled}
            />
            <small>
              {manual
                ? 'Manual card only · handle targets separately'
                : v.combat
                  ? 'Shared cast · spends the action on the board'
                  : 'Shared cast · applies effects to participants'}
            </small>
            {!v.combat && (
              <label className="bc-check">
                <input type="checkbox" checked={manual} onChange={() => setManual(!manual)} />
                Manual targets / private roll
              </label>
            )}
            {Object.entries(v.r.pc).flatMap(([who, other]) =>
              other.blends.map((x, j) => {
                const owner = who === v.self
                const partner =
                  Object.keys(v.r.pc).find((k) => (v.r.refs?.[k] ?? k) === x.partner) ??
                  (x.partner ? '' : who)
                if (!owner && partner !== v.self) return null
                const next = spells.find((sp) => sp.id === x.choices.blendWith)
                const together = partner !== who
                const stale =
                  together &&
                  (x.round !== (v.combat ? v.f.round : 0) || x.encounter !== (v.encounter ?? ''))
                return (
                  <div key={who + '-' + j} className="bc-held">
                    <small>
                      {stale ? 'Earlier blend' : 'Awaiting blend'} · {v.r.names[who]} ·{' '}
                      {spellsOf(other).find((sp) => sp.id === x.id)?.name ?? x.id} +{' '}
                      {v.r.names[partner] ?? 'Other caster'} · {next?.name ?? x.choices.blendWith}
                    </small>
                    <div className="bc-line">
                      {partner === v.self && next && !stale && (
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            select(next.id)
                            prepare(false)
                            setManual(false)
                            set({ ...basic, partner: who, blendWith: x.id, spend: { blend: 1 } })
                          }}
                        >
                          Plan paired spell
                        </button>
                      )}
                      {owner && (
                        <button
                          type="button"
                          onClick={() =>
                            send(
                              { action: 'clearBlend', id: x.id, choices: basic, index: j },
                              clear,
                            )
                          }
                        >
                          Close without refund
                        </button>
                      )}
                    </div>
                  </div>
                )
              }),
            )}
            {s.anchors.map(
              (x, index) =>
                x.id === id && (
                  <section key={index} className="bc-held">
                    <b>
                      {x.condition} ·{' '}
                      {x.permanent
                        ? 'Permanent'
                        : x.days < 1
                          ? Math.ceil(x.days * 24 * 60) + ' min left'
                          : +x.days.toFixed(2) + ' days left'}
                    </b>
                    <small>{plan(s, id, x.choices).details}</small>
                    <Exclusions r={v.r} saved={x.choices} />
                    {x.choices.keyed && (
                      <small>
                        {x.choices.keyed === 'name'
                          ? 'True name confirmed privately'
                          : 'Keyed by taglock'}
                      </small>
                    )}
                    {v.gm && !x.activation && (
                      <Classify
                        v={v}
                        index={index}
                        disabled={disabled}
                        send={(cast) => send(cast, clear)}
                      />
                    )}
                    {v.gm &&
                      x.activation &&
                      (x.activation === 'condition' &&
                      x.permanent &&
                      v.combat &&
                      anchorReview(v.f, s, v.self, index).reviewed ? (
                        <small>Reviewed this round</small>
                      ) : (
                        <div className="bc-line">
                          {x.activation === 'condition' ? (
                            <button
                              type="button"
                              onClick={() =>
                                send({ action: 'trigger', id, choices: c, index }, clear)
                              }
                            >
                              Trigger
                            </button>
                          ) : (
                            <>
                              <select
                                aria-label="Item user"
                                value={selectedUser}
                                onChange={(e) => setUser(e.target.value)}
                              >
                                <option value="">
                                  {itemUsers.length ? 'Choose a user' : 'No eligible user'}
                                </option>
                                {itemUsers.map((k) => (
                                  <option key={k} value={k}>
                                    {v.r.names[k]}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={disabled || !selectedUser}
                                onClick={() =>
                                  send(
                                    { action: 'item', id, target: selectedUser, choices: c, index },
                                    clear,
                                  )
                                }
                              >
                                Use item · 1 action · 1 stress
                              </button>
                            </>
                          )}
                        </div>
                      ))}
                    {!v.combat && (
                      <>
                        <AnchorWork
                          key={
                            id + '-' + index + '-' + x.later + '-' + (x.work?.sessions.length ?? 0)
                          }
                          index={index}
                          v={v}
                          disabled={disabled}
                          send={(m) => send(m, clear)}
                        />
                        {v.gm && !x.permanent && (
                          <Permanence
                            v={v}
                            disabled={disabled}
                            index={index}
                            send={(m) => send(m, clear)}
                          />
                        )}
                      </>
                    )}
                  </section>
                ),
            )}
          </>
        )}
        {held && (
          <section className="bc-held">
            <div className="bc-row">
              <b>Prepared · 1 action</b>
              <div className="bc-line">
                <button
                  type="button"
                  className="bc-primary"
                  disabled={disabled || !!releaseBlock}
                  onClick={() => act('release')}
                >
                  Release
                </button>
                <button type="button" disabled={disabled} onClick={() => act('cancel')}>
                  Cancel spell
                </button>
              </div>
            </div>
            <small>
              {releaseBlock && <strong>{releaseBlock} </strong>}
              {preparedDetails} ·{' '}
              {held.absorbed
                ? 'Resilience paid for this preparation.'
                : sick(s)
                  ? 'Sick prevents relief.'
                  : held.focused && focusRituals.includes(p.base)
                    ? 'Release keeps 1 stress until the ritual ends. Cancel relieves it now.'
                    : 'Relieve 1 stress.'}
            </small>
          </section>
        )}
        <section className="bc-formula" tabIndex={-1} data-section="formula">
          <div className="bc-heading">
            <h3>
              {preparing ? 'Prepare' : 'Cast'} · {p.casting}
            </h3>
            <small>
              {p.used} spent / {p.earned} available
            </small>
          </div>
          <p>{p.details}</p>
          <div className="bc-line">
            <button
              type="button"
              className="bc-primary"
              disabled={
                disabled ||
                !!p.errors.length ||
                (!!c.spend.blend && !!c.partner && c.partner !== v?.self && !c.simultaneous) ||
                !!(
                  v?.combat &&
                  !manual &&
                  (!['1 action', '1 round'].includes(p.casting) ||
                    ['Charm', 'Compulsion'].includes(p.base))
                )
              }
              onClick={() => act(preparing ? 'prepare' : 'cast')}
            >
              {p.test ? <Dices /> : <Sparkles />}
              {preparing ? 'Prepare' : 'Cast'}
              {p.test ? ' · Power ' + p.test.rating + '%' : ' spell'}
            </button>
            {p.test && (
              <RollAdjustment
                disabled={disabled || c.ruling !== undefined}
                value={c.adjust}
                change={(adjust) => change({ adjust, mode: 'auto' })}
              />
            )}
            {p.test && (
              <select
                aria-label="Power roll mode"
                value={c.mode}
                disabled={disabled}
                onChange={(e) => change({ mode: e.target.value as Choices['mode'] })}
              >
                <option value="auto">Auto · {modes[p.options[0]]}</option>
                {p.options.map((key) => (
                  <option key={key} value={key}>
                    {modes[key]}
                  </option>
                ))}
              </select>
            )}
            {p.test && v?.gm && (
              <RollRuling value={c.ruling} change={(ruling) => change({ ruling, mode: 'auto' })} />
            )}
            <button type="button" onClick={clear}>
              Reset
            </button>
          </div>
          {p.errors.length ? (
            <p role="alert">{p.errors.join(' ')}</p>
          ) : (
            <small>
              {p.test
                ? 'One control test · ' + p.triggers.join(', ')
                : 'Automatic · No Power roll.'}
              {p.test && p.modifiers.map((line) => ' ' + line + '.')}
              {preparing && ' On success, take 1 stress.'}
              {p.mode === 'edge' && p.test && ' Risk 1 stress.'}
              {p.mode === 'pay' && p.test && ' Take 1 stress.'}
            </small>
          )}
          {s.field === 'unstable' && (
            <small>
              Unstable field · one point required. If the kept control die is odd, choose two extra
              augmentations after rolling.
            </small>
          )}
          {p.unseen && <p role="alert">Unseen target · Automatically goes awry.</p>}
        </section>
        <div className="bc-line">
          {!held && (
            <label className="bc-check">
              <input
                type="checkbox"
                disabled={disabled}
                checked={preparing}
                onChange={() => prepare(!preparing)}
              />
              Prepare ahead
            </label>
          )}
          {tick('pressure', 'Under attack or moving fast')}
          {tick('subtle', 'Secret beyond 3 yd')}
        </div>
        <div className="bc-heading" tabIndex={-1} data-section="augment">
          <h3>Augmentations</h3>
          {p.base === 'Blast' && (
            <button
              type="button"
              disabled={disabled || spent || s.stress >= 4}
              onClick={() =>
                set({
                  ...basic,
                  target: c.target,
                  distance: c.distance,
                  pressure: c.pressure,
                  ingredient: true,
                  exertion: true,
                  spend: { range: 1, damage: 1 },
                })
              }
            >
              <Flame />
              20 yd · Wounded
            </button>
          )}
        </div>
        <div className="bc-costs">
          <div>
            {tick(
              'ingredient',
              spent ? 'Ingredient spent' : 'Ingredient +1',
              spent && !c.ingredient,
            )}
            {tick('exertion', 'Risk 1 stress +1')}
            {tick(
              'exhaust',
              (s.conditions.Exhausted || s.conditions.Drunk ? 'Become Sick' : 'Become Exhausted') +
                ' +1',
            )}
            {p.expert && tick('expert', 'Spell Expert +1')}
            {pick('time', 'Time', p.clocks)}
            {c.exertion && (
              <button
                type="button"
                disabled={disabled || s.stress >= 4}
                onClick={() => act('abandon')}
              >
                Abandon · take 1 stress
              </button>
            )}
          </div>
          <div>
            {Object.keys(fields)
              .filter((k) => !['other', 'mute', 'exempt'].includes(k))
              .map(effect)}
          </div>
        </div>
        {spent && (
          <div className="bc-supply">
            <button type="button" disabled={disabled} onClick={() => act('scrounge')}>
              <FlaskConical />
              Scrounge · Luck 50%
            </button>
            <RollAdjustment
              disabled={disabled}
              value={luck.adjust}
              change={(adjust) => setLuck({ adjust, mode: 'auto' })}
            />
            {scrounge.modifiers.map((line) => (
              <small key={line}>{line}</small>
            ))}
            {scrounge.options.length > 1 && (
              <label className="bc-check">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={scrounge.mode === 'edge' || scrounge.mode === 'pay'}
                  onChange={(e) =>
                    setLuck({
                      ...luck,
                      mode: e.target.checked ? (scrounge.net > 0 ? 'edge' : 'pay') : 'auto',
                    })
                  }
                />
                {scrounge.net > 0 ? 'Risk 1 stress for Edge' : 'Take 1 stress to ignore Snags'}
              </label>
            )}
            {scrounge.mode === 'free' && <small>Keep the better outcome at no stress cost.</small>}
            {scrounge.mode === 'snag' && <small>Keep the worse outcome.</small>}
            <small>
              After a few hours searching for this spell’s ingredient.
              {s.battleEdge && ' This roll uses the Company Edge even if you decline it.'}
            </small>
          </div>
        )}
        <details>
          <summary>Helpers, targeting and special effects</summary>
          <div className="bc-costs">
            <div>
              {(!v || manual) && pick('helpers', 'Helpers', ['None', '1', '2–4', '5+'])}
              {tick('taglock', 'Taglock +2')}
              {tick('dark', 'Sacrifice +2')}
            </div>
            <div>
              {(p.reach === 'Touch' || p.base === 'Charm') && tick('skin', 'Skin contact')}
              {p.reach.endsWith(' yd') || p.reach.includes('mile')
                ? tick('unseen', 'Unseen target')
                : null}
              {sp.name === 'Scrying' && tick('link', 'Close connection')}
              {effect('mute')}
              {effect('other')}
            </div>
          </div>
          <small>
            Each helper risks 1 stress. Resolve guilt under Power, guilt & spirits. Agree special
            effects and their cost with the GM.
          </small>
        </details>
        <details>
          <summary>Sleep and manual corrections</summary>
          <small>
            For private rolls or GM rulings. These boxes only change spell records. Correct stress
            separately.
          </small>
          <div className="bc-line">
            <label className="bc-check">
              <input
                type="checkbox"
                checked={spent}
                disabled={disabled}
                onChange={() => {
                  save({ spent: spent ? s.spent.filter((k) => k !== id) : [...s.spent, id] })
                  clear()
                }}
              />
              Ingredient spent
            </label>
            <label className="bc-check">
              <input
                type="checkbox"
                checked={!!held}
                disabled={disabled}
                onChange={() =>
                  save({
                    prepared: held
                      ? others
                      : [
                          ...others,
                          {
                            id,
                            details: p.details,
                            focused: p.duration === 'Concentration',
                            formula: JSON.stringify({
                              ...c,
                              mode: 'auto',
                              ruling: undefined,
                              adjust: undefined,
                            }),
                          },
                        ],
                  })
                }
              />
              Prepared
            </label>
            {p.duration === 'Concentration' && (
              <label className="bc-check">
                <input
                  type="checkbox"
                  checked={s.focus.id === id}
                  disabled={disabled}
                  onChange={() =>
                    save({
                      resilientFocus: false,
                      questionsLeft: 0,
                      fireFocus: '',
                      ...(s.focus.id === id
                        ? { focus: { id: '', details: '' } }
                        : beginFocus(id, p.details, c.spend)),
                    })
                  }
                />
                Concentrating
              </label>
            )}
          </div>
          <button
            type="button"
            disabled={disabled || (!s.prepared.length && !active)}
            onClick={() => act('sleep')}
          >
            Sleep · lose all preparation and end focus
          </button>
        </details>
      </div>
    </div>
  )
}
