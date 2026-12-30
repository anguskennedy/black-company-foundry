import { useState } from 'react'
import { Dices } from 'lucide-react'
import { cap } from '../src/rules/tables'
import { pendingAnchors } from './anchors'
import { AttackOptions, RollOptions } from './combat-options'
import { combatArms } from './enemies'
import { damage, diceCount, type Test } from './play'
import { advice, modifier, WeaponModes } from './roll-dialog'
import { SheetDialog } from './sheet-dialog'
import { move, options, preview, turn, unit, type Fight, type Move, type Roster } from './skirmish'

export type AttackView = {
  f: Fight
  r: Roster
  pc: string
  distances: Record<string, number>
  targets: string[]
  foe?: string
  count: number
  automatic: boolean
  target: (key: string) => void
  run: (m: Move) => Promise<void>
  open: () => Promise<void>
}

type Props = {
  view: AttackView
  choices: Test[]
  gm: boolean
  cancel: () => void
  perform: (job: () => Promise<void>) => Promise<void>
}

// An attack is a shared encounter move, including its costs, counter and Undo.
// Never fall back to a standalone weapon roll if a target or action disappears.
export function AttackDialog({ view, choices, gm, cancel, perform }: Props) {
  const { f, r, pc, foe, targets, distances, count } = view
  const [pick, set] = useState<Partial<Move>>({})
  const t = turn(f, r)
  const s = r.pc[pc]
  const n = foe && r.npc[foe]
  const unhorsed = !!foe && !!unit(f, foe).unhorsed
  const arms = n ? combatArms(n, unhorsed) : []
  const counter = arms.findIndex((a) => !a.range)
  const available = foe ? options(f, r, pc, foe) : []
  const legal = choices.filter((a) => available.some((o) => o.key === a.id))
  const base = legal.find((a) => a.id === pick.action) ?? legal[0]
  const block = pendingAnchors(f, r).length
    ? 'The GM must review permanent effects before anyone acts.'
    : t.reacting
      ? 'Resolve the enemy action before attacking.'
      : !t.pcs.includes(pc)
        ? unit(f, pc).spent
          ? 'You have already acted this round.'
          : 'This soldier cannot attack now.'
        : !targets.length
          ? 'No visible opponents in this encounter. Check the map with the GM.'
          : foe && !base
            ? 'This attack is unavailable. Check your action, weapon and ammunition on the encounter board.'
            : ''
  const m: Move = {
    ...move,
    ...pick,
    pc,
    foe: foe ?? '',
    action: base?.id,
    arm: pick.arm !== undefined && arms[pick.arm] && !arms[pick.arm].range ? pick.arm : counter,
    distance: foe ? distances[pc + ':' + foe] : 0,
  }
  const update = (patch: Partial<Move>) => set({ ...m, ...patch })
  // Effects or equipment can change while the pop-up is on screen.
  const baseline =
    !block && base && foe
      ? preview(f, r, { ...m, feat: undefined, context: [], hook: false })
      : undefined
  if (!baseline?.feats.includes(m.feat ?? '')) m.feat = undefined
  m.context = m.context?.filter((key) => baseline?.situations.some((x) => x.name === key)) ?? []
  if (unhorsed) m.hook = false
  if (!n || !n.slots?.some(Boolean)) m.trueName = false
  const p = baseline ? preview(f, r, m) : undefined
  const test = p?.attack
  const ready = !!test && !p.errors.length
  const automatic = view.automatic && p?.standardAttack
  return (
    <SheetDialog
      className="bc-roll bc-attack"
      kicker={r.names[pc] + ' · Round ' + f.round + (test ? ' · ' + cap(test.skill) : '')}
      title={choices[0].name}
      badge={test && <strong>{test.rating}%</strong>}
      cancel={cancel}
      disabled={!ready}
      confirm={() => {
        if (!ready) return
        cancel()
        void perform(() => view.run(m))
      }}
      action={
        <>
          <Dices /> Roll {p && diceCount(p.mode) === 2 ? '2d100' : 'd100'}
        </>
      }
    >
      {targets.length > 0 && (
        <label className="bc-opponent">
          Target
          <select
            aria-label="Target"
            data-dialog-focus={!foe ? '' : undefined}
            value={foe ?? ''}
            onChange={(e) => view.target(e.target.value)}
          >
            <option disabled value="">
              Choose an opponent…
            </option>
            {targets.map((k) => (
              <option key={k} value={k}>
                {r.names[k]} · {distances[pc + ':' + k]} yd
              </option>
            ))}
          </select>
        </label>
      )}
      {block ? (
        <>
          <p role="status">{block}</p>
          <button
            type="button"
            onClick={() => {
              cancel()
              void perform(view.open)
            }}
          >
            Open encounter
          </button>
        </>
      ) : !foe ? (
        <p role="status">
          {count > 1
            ? 'You have several targets. Choose one opponent.'
            : count
              ? 'Your target is not an available opponent.'
              : 'Choose an opponent here or target one on the map before clicking your weapon.'}
        </p>
      ) : (
        p &&
        test &&
        n && (
          <>
            <WeaponModes
              choices={legal}
              base={base}
              choose={(next) => {
                if (next.id !== base.id) set({ action: next.id })
              }}
            />
            <AttackOptions s={s} n={n} unhorsed={unhorsed} p={p} m={m} update={update} />
            {gm && p.reply && !test.ranged && arms.filter((a) => !a.range).length > 1 && (
              <label>
                Counter
                <select value={m.arm} onChange={(e) => update({ arm: +e.target.value })}>
                  {arms.map(
                    (a, i) =>
                      !a.range && (
                        <option key={i} value={i}>
                          {a.name} · {damage[a.hit]}
                        </option>
                      ),
                  )}
                </select>
              </label>
            )}
            <RollOptions gm={gm} s={s} m={m} p={p} update={update} />
            {p.impact && (
              <div aria-live="polite" className="bc-roll-damage">
                <div>
                  Hit <b>{p.impact.hit}</b>
                </div>
                <div>
                  Critical <b>{p.impact.critical}</b>
                </div>
              </div>
            )}
            <div className="bc-roll-mod">
              <span>Modifiers</span>
              <b>{modifier(p.net)}</b>
            </div>
            {p.reasons.map((line) => (
              <small key={line}>{line}</small>
            ))}
            {advice[p.mode] && <small>{advice[p.mode]}</small>}
            {p.errors.length > 0 ? (
              <div role="alert" className="bc-warning">
                {p.errors.join(' ')}
              </div>
            ) : (
              <small className="bc-apply">
                {gm || automatic
                  ? 'This public attack applies automatically.'
                  : 'The GM reviews your roll before it takes effect.'}
              </small>
            )}
          </>
        )
      )}
    </SheetDialog>
  )
}
