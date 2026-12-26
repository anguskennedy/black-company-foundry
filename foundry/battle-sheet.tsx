import {
  brief,
  counted,
  describe,
  hostile,
  side,
  sides,
  active,
  progress,
  type Side,
} from './objectives'
import { spellAreas } from './skirmish'
import { SectionLinks } from './section-links'
import { SourceArea } from './source-area'
import { NPCMagic } from './magic-panel'
import type { ArcaneView } from './weave'
import { pendingAnchors } from './anchors'
import { AnchorRound, type AnchorOrder } from './anchor-panel'
import { WarPanel, type Order } from './war-panel'
import { trait } from './traits'
import { RulingForm } from './orders'
import { quality, wornArmour, weaponsFor, wornName } from './equipment'
import { sick } from './arcana'
import { actions } from './play'
import { count } from './service'
import { type Ruling } from './skirmish'
import { otherLosses, type Numbers } from './ranks'
import { TacticsPanel } from './tactics-panel'
import type { Tactic } from './tactics'
import { useState } from 'react'
import {
  BookOpen,
  Dices,
  Shield,
  Swords,
  Undo2,
  Flame,
  RotateCcw,
  ChevronRight,
} from 'lucide-react'
import {
  armLabel,
  combatArms,
  profiles,
  profileFor,
  qualities,
  out,
  type Enemy,
  type Quality,
  type Arm,
} from './enemies'
import { canRoll, damage, stresses, modes } from './play'
import { castingBlock } from './sorcery'
import {
  move,
  attacksFull,
  ambushing,
  captor,
  captive,
  learnedBlasts,
  losesAction,
  rangeTarget,
  options,
  preview,
  turn,
  unit,
  remaining,
  type Move,
  type Roster,
  type Fight,
} from './skirmish'

type NPCProps = {
  arcane?: ArcaneView
  error?: (e: unknown) => void
  name: string
  img: string
  n: Enemy
  disabled: boolean
  save: (patch: Partial<Enemy>) => void
}
export function EnemySheet({ name, img, n, disabled, save, arcane, error }: NPCProps) {
  const profile = profileFor(n)
  return (
    <div className="bc-paper">
      <div className="bc-head">
        <div className="bc-identity">
          <img width="70" height="70" src={img} alt="" />
          <div>
            <h3>{out(n) ? 'Out of the fight' : 'NPC'}</h3>
            <h2>{name}</h2>
          </div>
        </div>
        <select
          aria-label="NPC profile"
          value={n.customName ? 'custom' : n.profile}
          disabled={disabled}
          onChange={(e) =>
            save({
              profile: e.target.value as Enemy['profile'],
              customName: '',
              customTraits: [],
              customWeapons: [],
            })
          }
        >
          {n.customName && (
            <option value="custom" disabled>
              {n.customName}
            </option>
          )}
          {Object.entries(profiles).map(([key, p]) => (
            <option key={key} value={key}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <div className="bc-scroll bc-enemy">
        <div className="bc-row">
          <label>
            Damage{' '}
            <select
              disabled={disabled}
              value={n.damage}
              onChange={(e) => save({ damage: +e.target.value })}
            >
              {damage.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className="bc-check">
            <input
              type="checkbox"
              checked={n.retreated}
              disabled={disabled}
              onChange={() => save({ retreated: !n.retreated })}
            />
            Retreated
          </label>
          <button
            type="button"
            disabled={disabled || out(n) || n.damage > 0}
            onClick={() => save({ damage: 1 })}
          >
            Stress → Stunned
          </button>
        </div>
        {!profile.traits.includes('Blooded') && (
          <label className="bc-check">
            <input
              type="checkbox"
              disabled={disabled}
              checked={!!n.withdrawWounded}
              onChange={() => save({ withdrawWounded: !n.withdrawWounded })}
            />
            Retreat instead of falling when Wounded
          </label>
        )}
        <div className="bc-heading">
          <h3>Weapons</h3>
          <small>Hit / critical</small>
        </div>
        {profile.weapons.map((w, i) => (
          <div key={i} className="bc-row">
            <div>
              {armLabel(w)}
              <small>{w.notes}</small>
            </div>
          </div>
        ))}
        <div className="bc-heading">
          <h3>Qualities</h3>
          <small>Soldiers roll all tests</small>
        </div>
        {profile.traits.map((k) => (
          <p key={k}>
            <b>{k}</b> {qualities[k]}
          </p>
        ))}
        {!disabled && (
          <NpcEditor
            key={JSON.stringify([n.profile, n.customName, n.customTraits, n.customWeapons])}
            n={n}
            save={save}
          />
        )}
        {arcane && error && (
          <NPCMagic
            key={JSON.stringify([n.slots, n.magnitude])}
            v={arcane}
            disabled={disabled}
            error={error}
          />
        )}
        <div className="bc-heading">
          <h3>Orders</h3>
          <small>Visible to sheet readers</small>
        </div>
        <textarea
          key={n.notes}
          aria-label="Orders"
          disabled={disabled}
          defaultValue={n.notes}
          rows={3}
          maxLength={1000}
          onBlur={(e) => {
            if (e.target.value !== n.notes) save({ notes: e.target.value })
          }}
        />
      </div>
    </div>
  )
}

function NpcEditor({ n, save }: Pick<NPCProps, 'n' | 'save'>) {
  const base = profiles[n.profile]
  const [name, rename] = useState(n.customName || base.name)
  const [traits, select] = useState<Quality[]>(n.customName ? (n.customTraits ?? []) : base.traits)
  const [weapons, edit] = useState<Arm[]>(() =>
    n.customName && n.customWeapons?.length
      ? n.customWeapons
      : base.weapons.map((w) => {
          const modifier = !w.range && base.traits.includes('Nervous') ? 1 : 0
          return { ...w, hit: w.hit + modifier, crit: w.crit + modifier }
        }),
  )
  const invalid =
    !name.trim() ||
    !weapons.length ||
    weapons.some(
      (w) =>
        !w.name.trim() ||
        !Number.isInteger(w.range ?? 0) ||
        !Number.isInteger(w.reload ?? 0) ||
        (w.range ?? 0) < 0 ||
        (w.range ?? 0) > 9999 ||
        (w.reload ?? 0) < 0 ||
        (w.reload ?? 0) > 99,
    ) ||
    traits.includes('Guarded') === traits.includes('Aggressive') ||
    ['Armoured', 'Heavy armour', 'Plate armour', 'Plate', 'Immense', 'Hide'].filter((t) =>
      traits.includes(t as Quality),
    ).length > 1 ||
    (traits.includes('Nervous') && (traits.includes('Cautious') || traits.includes('Vulnerable')))
  return (
    <details className="bc-custom">
      <summary>Custom weapons and qualities</summary>
      <label>
        Profile name
        <input value={name} maxLength={50} onChange={(e) => rename(e.target.value)} />
      </label>
      <small>
        Enter base damage. Cautious and Nervous reduce melee damage automatically. Use zero range
        for melee. If every weapon is ranged, the NPC can still counter unarmed.
      </small>
      {weapons.map((w, i) => {
        const set = (p: Partial<Arm>) => edit(weapons.map((x, j) => (j === i ? { ...x, ...p } : x)))
        return (
          <section key={i}>
            <div className="bc-line">
              <label>
                Weapon
                <input
                  value={w.name}
                  maxLength={50}
                  onChange={(e) => set({ name: e.target.value })}
                />
              </label>
              <button
                type="button"
                disabled={weapons.length === 1}
                onClick={() => edit(weapons.filter((_, j) => j !== i))}
              >
                Remove
              </button>
            </div>
            <div className="bc-line">
              {(['hit', 'crit'] as const).map((k) => (
                <label key={k}>
                  {k === 'hit' ? 'Hit' : 'Critical'}
                  <select value={w[k]} onChange={(e) => set({ [k]: +e.target.value })}>
                    {damage.map((d, j) => (
                      <option key={j} value={j}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="bc-line">
              <label>
                Range (yd)
                <input
                  type="number"
                  min={0}
                  max={9999}
                  value={w.range ?? 0}
                  onChange={(e) => set({ range: +e.target.value })}
                />
              </label>
              <label>
                Reload
                <input
                  type="number"
                  min={0}
                  max={99}
                  value={w.reload ?? 0}
                  onChange={(e) => set({ reload: +e.target.value })}
                />
              </label>
              <label className="bc-check">
                <input
                  type="checkbox"
                  checked={!!w.pierce}
                  onChange={() => set({ pierce: !w.pierce, ignoreArmour: false })}
                />
                Piercing
              </label>
              <label className="bc-check">
                <input
                  type="checkbox"
                  checked={!!w.ignoreArmour}
                  onChange={() => set({ ignoreArmour: !w.ignoreArmour, pierce: false })}
                />
                Ignore armour
              </label>
            </div>
            <label>
              Notes
              <input
                value={w.notes ?? ''}
                maxLength={160}
                onChange={(e) => set({ notes: e.target.value })}
              />
            </label>
          </section>
        )
      })}
      <button type="button" onClick={() => edit([...weapons, { name: '', hit: 2, crit: 4 }])}>
        Add weapon
      </button>
      <p>
        Choose Guarded or Aggressive, and at most one armour type. Nervous combines Cautious and
        Vulnerable.
      </p>
      <div className="bc-line">
        {(Object.keys(qualities) as Quality[]).map((q) => (
          <label className="bc-check" title={qualities[q]} key={q}>
            <input
              type="checkbox"
              checked={traits.includes(q)}
              onChange={() =>
                select(traits.includes(q) ? traits.filter((k) => k !== q) : [...traits, q])
              }
            />
            {q === 'Plate' ? 'Heavy plate' : q}
          </label>
        ))}
      </div>
      <button
        type="button"
        className="bc-primary"
        disabled={invalid}
        onClick={() =>
          save({ customName: name.trim(), customTraits: traits, customWeapons: weapons })
        }
      >
        Save profile
      </button>
      <small>Choosing a standard profile replaces your custom settings.</small>
    </details>
  )
}
export type Command =
  | 'anchor'
  | 'war'
  | 'siege'
  | 'round'
  | 'undo'
  | 'restart'
  | 'goal'
  | 'award'
  | 'deduct'
  | 'momentum'
  | 'ready'
  | 'consciousness'
  | 'finish'
  | 'ranks'
  | 'losses'
  | 'tactic'
  | 'rollTactic'
  | 'cancelTactic'
  | 'owed'
  | 'served'
  | 'release'
  | 'ruling'
  | 'Victory'
  | 'Defeat'
  | 'Abandoned'
  | 'reopen'
type BoardProps = {
  delegates?: Record<string, { id: string; name: string }[]>
  call?: { ref: string; name: string; player: string; kind: string; rolled: boolean }
  name: string
  f: Fight
  r: Roster
  images: Record<string, string>
  owned: string[]
  gm: boolean
  undo: boolean
  distances: Record<string, number>
  open: (key: string, spells?: boolean) => void
  run: (
    m: Move | Command,
    who?: string | Ruling | Order | Tactic | Numbers | AnchorOrder,
  ) => Promise<void>
  error: (e: unknown) => void
}
export function BattleSheet({
  name,
  delegates,
  call,
  f,
  r,
  images,
  owned,
  gm,
  undo,
  distances,
  open,
  run,
  error,
}: BoardProps) {
  const t = turn(f, r)
  const opening = !t.result && pendingAnchors(f, r).length > 0
  const [busy, setBusy] = useState(false)
  const [pick, set] = useState({ ...move, arm: -1 })
  const o = brief(f)
  const first = t.pcs.find((k) => owned.includes(k)) ?? t.pcs[0]
  const preferred = t.targets.find((k) => k === pick.foe)
  const pc =
    t.pcs.find((k) => k === pick.pc && (!preferred || hostile(f, r, k, preferred))) ??
    (preferred ? t.pcs.find((k) => hostile(f, r, k, preferred)) : undefined) ??
    (t.reacting ? t.pcs.find((k) => t.targets.some((n) => hostile(f, r, k, n))) : undefined) ??
    first
  const rivals = t.targets.filter((k) => pc && hostile(f, r, pc, k))
  const foe = rivals.find((k) => k === pick.foe) ?? rivals[0] ?? pc
  const available = options(f, r, pc, foe)
  const action = available.find((a) => a.key === pick.action)?.key ?? available[0]?.key
  const s = r.pc[pc],
    n = r.npc[foe]
  const arms = n ? combatArms(n, unit(f, foe).unhorsed) : []
  const patients = Object.keys(r.pc).filter((k) => k !== pc && side(f, r, k) === side(f, r, pc))
  const patient = patients.includes(pick.patient)
    ? pick.patient
    : (patients.find((k) => !r.pc[k].treated && r.pc[k].damage >= 2 && r.pc[k].damage <= 4) ??
      patients[0])
  const target = rangeTarget({ action, patient, foe })
  const measured = distances[pc + ':' + target]
  const distance = measured ?? 0
  const arm =
    pick.arm >= 0 && arms[pick.arm]
      ? pick.arm
      : Math.max(
          0,
          arms.findIndex((w) => !!w.range === (t.reacting && distance > 10)),
        )
  const energies = s ? learnedBlasts(s) : []
  const m = {
    ...pick,
    pc,
    foe,
    arm,
    distance,
    patient,
    action,
    sourceArea: action === pick.action && foe === pick.foe ? pick.sourceArea : undefined,
    blastId: energies.some((sp) => sp.id === pick.blastId) ? pick.blastId : undefined,
  }
  const update = (patch: Partial<Move>) => set({ ...m, ...patch })
  // A reaction or another player's action can change the selected soldier.
  const baseline = action ? preview(f, r, { ...m, feat: undefined, context: [] }) : null
  if (!quality(baseline?.attack?.weapon?.id, 'Hooked') || unit(f, foe).unhorsed) m.hook = false
  if (!baseline?.feats.includes(m.feat ?? '')) m.feat = undefined
  m.context = m.context?.filter((k) => baseline?.situations.some((x) => x.name === k)) ?? []
  const p = action ? preview(f, r, m) : null
  const complete = !!t.result
  const opposition = !!pc && side(f, r, pc) === 'opposition'
  const held = opposition ? !!f.otherMomentum : f.momentum
  const act = async (
    command: Move | Command,
    who?: string | Ruling | Order | Tactic | Numbers | AnchorOrder,
  ) => {
    if (busy) return
    setBusy(true)
    try {
      await run(command, who)
      set({ ...move, arm: -1 })
    } catch (e) {
      error(e)
    } finally {
      setBusy(false)
    }
  }
  const roster = (people: string[], team: Side) =>
    people.length > 0 && (
      <section key={team}>
        <div className="bc-heading">
          <h3>{sides[team]}</h3>
          <small>
            {people.length} {people.length === 1 ? 'token' : 'tokens'}
          </small>
        </div>
        {people.map((key) => {
          const hero = r.pc[key],
            npc = r.npc[key],
            u = unit(f, key)
          const gone = active(team) && (hero ? !t.company.includes(key) : out(npc))
          const can = hero
            ? t.pcs.includes(key)
            : !p?.aid && t.targets.includes(key) && t.pcs.some((k) => hostile(f, r, k, key))
          const selected = can && key === (hero ? pc : foe)
          const ammo = hero
            ? new Map(
                weaponsFor(hero).flatMap((w) =>
                  w.ammunition && count(hero, w.id) ? [[w.ammunition.id, w.ammunition.name]] : [],
                ),
              )
            : new Map<string, string>()
          const status = !active(team)
            ? sides[team]
            : hero?.unconscious && hero.damage < 5
              ? 'Unconscious'
              : gone
                ? npc?.retreated
                  ? 'Fled'
                  : 'Out'
                : captor(f, r, key)
                  ? 'Restrained'
                  : ambushing(f) && team !== f.opening && !u.spent
                    ? 'Surprised'
                    : t.phase === 'Extra action' && key === pc
                      ? 'Extra'
                      : f.pending === key
                        ? 'Reply'
                        : npc?.damage === 1
                          ? 'Lose turn'
                          : u.spent
                            ? 'Spent'
                            : (hero ? losesAction(hero, u) : u.skip)
                              ? 'Lose turn'
                              : 'Ready'
          const details = [
            damage[(hero ?? npc).damage],
            hero ? (hero.stress ? stresses[hero.stress] : '') : profileFor(npc).name,
            hero?.battleEdge ? 'Company Edge' : '',
            ...((hero ?? npc).effects?.map((e) => e.name) ?? []),
            u.careful ? 'Careful' : '',
            u.nimble ? 'Nimble' : '',
            u.used?.length ? u.used.join(', ') + ' used' : '',
            hero?.worn ? wornName(hero) : '',
            u.reload
              ? 'Reload ' +
                (u.loads
                  ? Object.entries(u.loads)
                      .map(([name, n]) => name + ' ' + n)
                      .join(', ')
                  : u.reload)
              : '',
            ...Array.from(ammo, ([id, name]) => remaining(hero, id, u) + ' ' + name.toLowerCase()),
            u.thrown?.length ? u.thrown.length + ' thrown' : '',
            u.unhorsed ? 'Unhorsed' : '',
            u.broken.length ? 'Fumbled' : '',
          ].filter(Boolean)
          return (
            <div className={'bc-fighter' + (gone ? ' bc-out' : '')} key={key}>
              <button
                type="button"
                className="bc-action"
                disabled={busy || !can}
                aria-pressed={selected}
                onClick={() =>
                  set({
                    ...move,
                    pc: hero ? key : pc,
                    foe: hero ? (hostile(f, r, key, foe) ? foe : '') : key,
                    arm: -1,
                  })
                }
              >
                <img src={images[key]} alt="" width={31} height={31} />
                <div>
                  <div className="bc-heading">
                    <b>{r.names[key]}</b>
                    <small>{status}</small>
                  </div>
                  <small>{details.join(' · ')}</small>
                </div>
              </button>
              <button
                type="button"
                aria-label={'Open ' + r.names[key]}
                title="Open sheet"
                onClick={() => open(key)}
              >
                <BookOpen />
              </button>
            </div>
          )
        })}
      </section>
    )
  return (
    <div className="bc-paper bc-board">
      <div className="bc-battle-head">
        <div>
          <h3>
            Round {f.round} · {t.phase}
          </h3>
          <h2>{name}</h2>
        </div>
        <div className="bc-objective">
          <h3>{o.name}</h3>
          <small>{describe(f)}</small>
          {counted(o.rule) && f.goal <= 12 && (
            <div className="bc-pips">
              {Array.from({ length: f.goal }, (_, i) => (
                <i key={i} className={i < progress(f) ? 'filled' : ''} />
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          disabled={!gm || busy}
          aria-pressed={held}
          title={'GM · Toggle Momentum for ' + (opposition ? 'Opposition' : 'Company')}
          onClick={() => act('momentum', opposition ? 'opposition' : 'company')}
        >
          <Flame />
          {opposition && 'Opposition · '}Momentum {held ? 'held' : 'spent'}
        </button>
      </div>
      <SectionLinks
        name="Encounter shortcuts"
        links={{
          Round: 'round',
          Roster: 'roster',
          Action: 'action',
          ...(p ? { 'Roll details': 'resolve' } : {}),
        }}
      />
      <div className="bc-scroll">
        <div className="bc-mission" tabIndex={-1} data-section="round">
          {o.detail && <p>{o.detail}</p>}
          {gm && (
            <div className="bc-line">
              <button type="button" disabled={busy} onClick={() => act('goal')}>
                Edit encounter
              </button>
              {counted(o.rule) && o.rule !== 'rounds' && (
                <>
                  <button type="button" disabled={busy || !f.hits} onClick={() => act('deduct')}>
                    −1 success
                  </button>
                  <button type="button" disabled={busy} onClick={() => act('award')}>
                    +1 success
                  </button>
                </>
              )}
              {o.result ? (
                <button type="button" disabled={busy} onClick={() => act('reopen')}>
                  Reopen
                </button>
              ) : (
                <>
                  <button type="button" disabled={busy} onClick={() => act('Victory')}>
                    Complete
                  </button>
                  <button type="button" disabled={busy} onClick={() => act('Defeat')}>
                    Fail
                  </button>
                  <button type="button" disabled={busy} onClick={() => act('Abandoned')}>
                    Abandon
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        {opening && !gm && (
          <p role="status">
            Waiting for the GM to review permanent anchors. Respond to spell requests in Table or
            chat.
          </p>
        )}
        {gm && !complete && (
          <AnchorRound
            field={{ f, r, distances, combat: true }}
            disabled={busy || !!call}
            send={(o) => act('anchor', o)}
          />
        )}
        <WiderRanks
          key={f.ranks?.allies + '-' + f.ranks?.foes}
          f={f}
          gm={gm}
          busy={busy}
          complete={complete}
          save={(m) => act('ranks', m)}
          finish={() => act('losses')}
        />
        {f.units
          .filter(
            (u) => u.fieldWound && r.pc[u.id]?.actionOwed && u.seenWounds === r.pc[u.id].woundCount,
          )
          .map((u) => (
            <div className="bc-line" key={u.id}>
              <b>{r.names[u.id]} · Field wound</b> Lose the next action unless already served.
              {gm && (
                <>
                  <button type="button" disabled={busy} onClick={() => act('owed', u.id)}>
                    Still owed
                  </button>
                  <button type="button" disabled={busy} onClick={() => act('served', u.id)}>
                    Already lost
                  </button>
                </>
              )}
            </div>
          ))}
        {call && (
          <div className="bc-line">
            <b>
              {call.name} · {call.kind}
            </b>{' '}
            {call.rolled ? 'Awaiting GM review in chat' : 'Requested from ' + call.player}
            {gm ? (
              <button type="button" disabled={busy} onClick={() => act('cancelTactic', call.ref)}>
                Cancel request
              </button>
            ) : (
              !call.rolled && (
                <button type="button" disabled={busy} onClick={() => act('rollTactic', call.ref)}>
                  Roll {call.kind}
                </button>
              )
            )}
          </div>
        )}
        <TacticsPanel
          delegates={delegates}
          f={f}
          r={r}
          gm={gm}
          busy={busy || !!call || opening}
          submit={(o) => act('tactic', o)}
          release={(k) => act('release', k)}
        />
        {(!ambushing(f) || complete) && (
          <WarPanel
            delegates={delegates}
            f={f}
            r={r}
            gm={gm}
            busy={busy || !!call || opening}
            submit={(o) =>
              act(
                ['build', 'select', 'break', 'fire', 'repair', 'avoid', 'impact'].includes(o.kind)
                  ? 'siege'
                  : 'war',
                o,
              )
            }
          />
        )}
        <div className="bc-field">
          <div tabIndex={-1} data-section="roster">
            {(Object.keys(sides) as Side[]).map((team) =>
              roster(
                Object.keys(r.names).filter((k) => side(f, r, k) === team),
                team,
              ),
            )}
          </div>
          <div className="bc-orders" tabIndex={-1} data-section="action">
            {p && (
              <>
                <div className="bc-heading">
                  <h3>{t.reacting ? 'NPC action' : 'Soldier action'}</h3>
                  <small>
                    {measured === undefined
                      ? 'Check distance'
                      : (p.aid ? 'Patient · ' : '') + measured + ' yd'}
                  </small>
                </div>
                <div className="bc-match">
                  {r.names[t.reacting ? foe : pc]}{' '}
                  {pc !== target && (
                    <>
                      <ChevronRight />
                      {r.names[t.reacting ? pc : target]}
                    </>
                  )}
                </div>
                <small>
                  {p.aid
                    ? [
                        damage[r.pc[patient].damage],
                        r.pc[patient].unconscious && 'Unconscious',
                        r.pc[patient].treated && 'Treated',
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : n
                      ? profileFor(n).traits.join(' · ')
                      : 'No active NPC opponent'}
                </small>
                {t.reacting && attacksFull(f, r, pc) && (
                  <p>
                    {r.names[pc]} has faced the required attacks. Choose another target or a
                    different action.
                  </p>
                )}
                {t.phase === 'Response' && <p>Ranged miss. Resolve this foe’s action now.</p>}
                {t.phase === 'Enemies' && !t.volley && (
                  <p>
                    Guarded attacks left ·{' '}
                    {side(f, r, foe) === 'company' ? t.alliedGuards : t.guards}. Each unused
                    Aggressive foe may act.
                  </p>
                )}
                {gm && t.canFinish && (
                  <button type="button" disabled={busy} onClick={() => act('finish')}>
                    End enemy actions
                  </button>
                )}
                {!t.reacting &&
                  s &&
                  !castingBlock(s) &&
                  !losesAction(s, unit(f, pc)) &&
                  !captor(f, r, pc) &&
                  !captive(f, r, pc) &&
                  (s.enlistment.spells.length > 0 || s.learned.length > 0) && (
                    <button type="button" onClick={() => open(pc, true)}>
                      <BookOpen /> Cast from Spells · uses this action
                    </button>
                  )}
                {t.reacting &&
                  !t.volley &&
                  !captor(f, r, foe) &&
                  !captive(f, r, foe) &&
                  n?.slots?.some(Boolean) &&
                  gm && (
                    <button type="button" onClick={() => open(foe)}>
                      Open NPC sorcery
                    </button>
                  )}
                <label>
                  Action
                  <select
                    aria-label="Action"
                    value={action}
                    onChange={(e) => set({ ...move, pc, foe, arm: -1, action: e.target.value })}
                  >
                    {available.map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </label>
                {action === 'task' && (
                  <label>
                    Skill
                    <select
                      value={m.skill ?? 'agility'}
                      onChange={(e) =>
                        update({ skill: e.target.value, feat: undefined, context: [] })
                      }
                    >
                      {actions(s).checks.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} · {a.rating}%
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {(p.defending || (p.attack && !p.attack.ranged && p.reply)) && (
                  <>
                    <label>
                      {p.defending ? 'Enemy weapon' : 'Counter'}
                      <select value={arm} onChange={(e) => update({ arm: +e.target.value })}>
                        {arms.map((w, i) => (
                          <option key={i} value={i}>
                            {w.name} · {damage[w.hit]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <small>{arms[arm]?.notes}</small>
                  </>
                )}
                {p.aid && (
                  <label>
                    Patient
                    <select value={patient} onChange={(e) => update({ patient: e.target.value })}>
                      {patients.map((k) => (
                        <option key={k} value={k}>
                          {r.names[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {p.magic && (
                  <SourceArea
                    areas={spellAreas(r, p.magic.id)}
                    value={m.sourceArea}
                    change={(sourceArea) => update({ sourceArea })}
                  />
                )}
                {p.spell && (
                  <label>
                    Blast energy
                    <select
                      value={p.magic?.id}
                      onChange={(e) => update({ blastId: e.target.value, sourceArea: undefined })}
                    >
                      {energies.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.name}
                          {s.spent.includes(sp.id) ? ' · ingredient spent' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {p.spell && (
                  <label className="bc-check">
                    <input
                      type="checkbox"
                      checked={m.pressure}
                      onChange={() => update({ pressure: !m.pressure })}
                    />
                    Under attack or moving fast
                  </label>
                )}
                {action === 'take' && wornArmour(s)?.id === 'light-armour' && (
                  <label className="bc-check">
                    <input
                      type="checkbox"
                      checked={!!m.odd}
                      onChange={(e) => update({ odd: e.target.checked })}
                    />
                    Odd roll · light armour
                  </label>
                )}
                {quality(p.attack?.weapon?.id, 'Hooked') && !unit(f, foe).unhorsed && (
                  <label className="bc-check">
                    <input
                      type="checkbox"
                      checked={!!m.hook}
                      onChange={(e) => update({ hook: e.target.checked })}
                    />
                    Hook a mounted foe · dismount on hit
                  </label>
                )}
                {(p.attack || p.defending) && (
                  <label>
                    {p.defending ? 'Enemy tactic' : 'Tactic'}
                    <select
                      value={m.stance}
                      onChange={(e) => update({ stance: e.target.value as Move['stance'] })}
                    >
                      <option value="ordinary">Ordinary</option>
                      {p.attack && <option value="careful">Careful · −1 both ways</option>}
                      <option value="called" disabled={p.enemyShotBlocked}>
                        {p.enemyShotBlocked
                          ? 'Called · blocked by enemy Snag'
                          : 'Called · +1, ignore armour'}
                      </option>
                    </select>
                  </label>
                )}
                {((p.attack && n.slots?.some(Boolean)) ||
                  (p.defending && (s.enlistment.spells.length || s.learned.length) > 0)) && (
                  <label className="bc-check">
                    <input
                      type="checkbox"
                      checked={!!m.trueName}
                      onChange={() => update({ trueName: !m.trueName })}
                    />
                    Inscribed true name · +2 and bypass their spells
                  </label>
                )}
                {p.defending && (
                  <label className="bc-check">
                    <input
                      type="checkbox"
                      checked={!!m.enemySnag}
                      onChange={() => update({ enemySnag: !m.enemySnag })}
                    />
                    Additional enemy Snag (+1 Edge to defend)
                  </label>
                )}
                {p.test?.daily && (
                  <section>
                    <h3>Participants</h3>
                    {t.company
                      .filter((k) => side(f, r, k) === side(f, r, pc))
                      .map((k) => (
                        <label key={k} className="bc-check">
                          <input
                            type="checkbox"
                            checked={!!m.recipients?.includes(k)}
                            onChange={() =>
                              update({
                                recipients: m.recipients?.includes(k)
                                  ? m.recipients.filter((x) => x !== k)
                                  : [...(m.recipients ?? []), k],
                              })
                            }
                          />
                          {r.names[k]} · {stresses[r.pc[k].stress]} {sick(r.pc[k]) ? ' · Sick' : ''}
                        </label>
                      ))}
                  </section>
                )}
                {p.feats.length > 0 && (
                  <label>
                    Combat feat or weapon option
                    <select
                      value={m.feat ?? ''}
                      onChange={(e) => update({ feat: e.target.value, context: [], pay: false })}
                    >
                      <option value="">No feat</option>
                      {p.feats.map((k) => (
                        <option key={k} value={k}>
                          {[k, ...(trait(s, k)?.choices ?? [])].join(' · ')}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {p.situations.map((x) => (
                  <label key={x.name} className="bc-check">
                    <input
                      type="checkbox"
                      checked={m.context?.includes(x.name)}
                      onChange={() =>
                        update({
                          context: m.context?.includes(x.name)
                            ? m.context.filter((k) => k !== x.name)
                            : [...(m.context ?? []), x.name],
                        })
                      }
                    />
                    {x.name} · {x.label}
                  </label>
                ))}
                {p.attack && p.momentum && (
                  <label>
                    Momentum
                    <select
                      value={m.momentum}
                      onChange={(e) => update({ momentum: e.target.value as Move['momentum'] })}
                    >
                      <option value="damage">+1 damage</option>
                      <option value="edge">Edge</option>
                    </select>
                  </label>
                )}
                {gm && p.test && !p.magic && (
                  <label>
                    {p.defending ? 'Defender situation' : 'Situation'}
                    <select value={m.adjust} onChange={(e) => update({ adjust: +e.target.value })}>
                      {[-3, -2, -1, 0, 1, 2, 3].map((i) => (
                        <option key={i} value={i}>
                          {i === 0
                            ? 'No adjustment'
                            : Math.abs(i) +
                              (i > 0 ? ' Edge' : ' Snag') +
                              (Math.abs(i) > 1 ? 's' : '')}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {p.test &&
                  !p.magic?.choices.exertion &&
                  !p.aid &&
                  !p.fixed &&
                  p.net < 0 &&
                  canRoll(s, 'pay', p.net) && (
                    <label className="bc-check">
                      <input
                        type="checkbox"
                        checked={m.pay}
                        onChange={() => update({ pay: !m.pay })}
                      />
                      Take 1 stress to ignore Snags
                    </label>
                  )}
                {p.test &&
                  !p.magic?.choices.exertion &&
                  !p.aid &&
                  !p.fixed &&
                  p.net > 0 &&
                  p.net < 3 &&
                  s.stress < 4 && (
                    <label className="bc-check">
                      <input
                        type="checkbox"
                        checked={m.edge}
                        onChange={() => update({ edge: !m.edge })}
                      />
                      Risk 1 stress for Edge
                    </label>
                  )}
                <div className="bc-formula" tabIndex={-1} data-section="resolve">
                  {p.reasons.map((line, i) => (
                    <small key={i}>{line}</small>
                  ))}
                  {p.errors.length > 0 && <p role="alert">{p.errors.join(' ')}</p>}
                  <button
                    type="button"
                    className="bc-primary"
                    disabled={
                      busy ||
                      opening ||
                      !!p.errors.length ||
                      (!gm && (!owned.includes(pc) || (t.reacting && !p.defending && !p.grappling)))
                    }
                    onClick={() => act(p.spell ? { ...m, blastId: p.magic?.id } : m)}
                  >
                    {p.test ? <Dices /> : t.reacting ? <Shield /> : <Swords />}
                    {p.test
                      ? (p.defending
                          ? 'Defend'
                          : p.spell
                            ? 'Cast · Power'
                            : p.aid
                              ? 'Treat'
                              : action === 'task' ||
                                  p.grappling ||
                                  action === 'escape' ||
                                  p.test.daily ||
                                  action === 'resist-stun'
                                ? 'Test'
                                : 'Attack') +
                        ' · ' +
                        p.test.rating +
                        '% · ' +
                        modes[p.mode]
                      : 'Resolve action'}
                  </button>
                  <small>
                    {opening
                      ? 'Review permanent anchors at the top of the round first.'
                      : gm
                        ? 'Public rolls apply immediately.'
                        : !owned.includes(pc)
                          ? 'Only the owner of ' + r.names[pc] + ' or the GM can roll this action.'
                          : t.reacting && !p.defending && !p.grappling
                            ? 'The GM resolves this NPC action.'
                            : 'The GM reviews your public result in Table or chat.'}
                  </small>
                </div>
                <small>
                  {p.aid
                    ? 'Choose a patient. Use the map to check that the medic can reach them.'
                    : t.reacting
                      ? 'Select the defending soldier and the acting enemy.'
                      : 'Select a soldier and a foe. Move tokens on the map. Use the book icons to open sheets.'}
                </small>
              </>
            )}
            {!p && (
              <section className="bc-ending">
                <Swords />
                <h2>{t.phase}</h2>
                <p>
                  {complete
                    ? o.name
                    : t.phase === 'Round over'
                      ? !ambushing(f) && f.war && f.war.resolved !== f.round
                        ? 'Resolve the Company round under Major battle.'
                        : 'All actions are resolved. Momentum carries over.'
                      : t.phase === 'Awaiting GM'
                        ? 'No active combatants. The GM can resolve the objective or add reinforcements.'
                        : 'The GM can record actions for these combatants below.'}
                </p>
                {gm &&
                  t.phase === 'Round over' &&
                  (ambushing(f) || !f.war || f.war.resolved === f.round) && (
                    <button
                      type="button"
                      className="bc-primary"
                      disabled={busy}
                      onClick={() => act('round')}
                    >
                      Start round {f.round + 1}
                    </button>
                  )}
              </section>
            )}
            {gm && !complete && (
              <RulingForm f={f} r={r} busy={busy} submit={(m) => act('ruling', m)} />
            )}
            {gm && (
              <details>
                <summary>GM rulings</summary>
                <div className="bc-line">
                  {Object.keys(r.pc)
                    .filter((k) => r.pc[k].damage !== 5)
                    .map((k) => (
                      <button
                        type="button"
                        key={k}
                        disabled={busy}
                        onClick={() => act('consciousness', k)}
                      >
                        {r.pc[k].unconscious ? 'Wake ' + r.names[k] : r.names[k] + ' · unconscious'}
                      </button>
                    ))}
                </div>
                <p>
                  Unconscious soldiers lose concentration and held spells. They can receive first
                  aid.
                </p>
                <p>Select a name to correct a spent action.</p>
                <div className="bc-line">
                  {f.units.map((u) => (
                    <button
                      type="button"
                      key={u.id}
                      disabled={busy}
                      onClick={() => act('ready', u.id)}
                    >
                      {r.names[u.id]} · {u.spent ? 'restore' : 'spend'}
                    </button>
                  ))}
                </div>
              </details>
            )}
          </div>
        </div>
      </div>
      <div className="bc-tray bc-row">
        <div>
          <h3>Last action</h3>
          <small>{f.last}</small>
        </div>
        {gm && (
          <div className="bc-line">
            <button type="button" disabled={!undo || busy} onClick={() => act('undo')}>
              <Undo2 />
              Undo
            </button>
            <button type="button" disabled={busy} onClick={() => act('restart')}>
              <RotateCcw />
              Replay
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function WiderRanks({
  f,
  gm,
  busy,
  complete,
  save,
  finish,
}: {
  f: Fight
  gm: boolean
  busy: boolean
  complete: boolean
  save: (n: Numbers) => void
  finish: () => void
}) {
  const g = f.ranks
  const [numbers, set] = useState<Numbers>({ allies: g?.allies ?? 0, foes: g?.foes ?? 0 })
  if (!gm && !g) return null
  const closed = g?.resolved === f.round
  return (
    <div className="bc-war">
      <details>
        <summary>
          Wider fighting
          {g
            ? ' · ' +
              (g.allies - g.wounded.allies) +
              ' allies · ' +
              (g.foes - g.wounded.foes) +
              ' foes standing'
            : ''}
        </summary>
        <small>
          Count only NPCs outside the immediate fight. Each full ten still fighting suffers one
          wound on the losing side. Ties favour the Company. No attacks means no losses.
        </small>
        {gm && (
          <div className="bc-line">
            {(['allies', 'foes'] as const).map((k) => (
              <label key={k}>
                Starting {k}
                <input
                  type="number"
                  min={g?.wounded[k] ?? 0}
                  max={99999}
                  value={numbers[k]}
                  onChange={(e) => set({ ...numbers, [k]: Number(e.target.value) })}
                />
              </label>
            ))}
            <button
              type="button"
              disabled={
                busy || (numbers.allies === (g?.allies ?? 0) && numbers.foes === (g?.foes ?? 0))
              }
              onClick={() => save(numbers)}
            >
              Set numbers
            </button>
          </div>
        )}
        {g && (
          <>
            <p>
              Wounded so far · {g.wounded.allies} allies · {g.wounded.foes} foes
            </p>
            {g.last && <small>{g.last}</small>}
            {!closed && (
              <small>
                Projected · {otherLosses(f).line}
                {complete ? '' : ' · applied on round advance'}
              </small>
            )}
            {gm && complete && !closed && (
              <button type="button" disabled={busy} onClick={finish}>
                Record final round losses
              </button>
            )}
          </>
        )}
      </details>
    </div>
  )
}
