import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Dices } from 'lucide-react'
import { cap } from '../src/rules/tables'
import { forceRange } from './arcana'
import { quality, weaponKey } from './equipment'
import {
  activeInjuries,
  diceCount,
  modes,
  rollOptions,
  sheetDamage,
  sheetPlan,
  testBlock,
  type Live,
  type Mode,
  type Test,
  type TestOptions,
} from './play'
import { RollRuling } from './roll-ruling'
import { circumstances, techniques, trait, twoHanded } from './traits'

// Keep every attack ID for the rules and chat, but list the physical item once.
// The primary profile always comes first, irrespective of the order gear was issued.
export function weaponGroups(attacks: Test[]) {
  const groups = new Map<string, Test[]>()
  for (const t of attacks) {
    const key = weaponKey(t.weapon!.id)
    const group = groups.get(key) ?? []
    if (t.id === 'weapon-' + key) group.unshift(t)
    else group.push(t)
    groups.set(key, group)
  }
  return [...groups.values()]
}

type Props = {
  s: Live
  soldier: string
  choices: Test[]
  gm: boolean
  combat: boolean
  cancel: () => void
  submit: (id: string, mode: Mode, selection: TestOptions) => void
}

const advice = {
  normal: '',
  edge: 'Keep the better outcome. Risk 1 stress on failure.',
  free: 'Keep the better outcome at no stress cost.',
  snag: 'Keep the worse outcome.',
  pay: 'Take 1 stress now to roll once.',
}
function modifier(n: number) {
  if (!n) return 'No Edges or Snags'
  return Math.abs(n) + (n > 0 ? ' Edge' : ' Snag') + (Math.abs(n) === 1 ? '' : 's')
}

export function RollDialog({ s, soldier, choices, gm, combat, cancel, submit }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  const [primary] = choices
  const [selected, setSelected] = useState(primary.id)
  const [manual, setManual] = useState<Mode>()
  const [context, setContext] = useState<string[]>([])
  const [ruling, setRuling] = useState<number>()
  const [confirmedReach, confirmReach] = useState(0)
  const [feat, setFeat] = useState('')
  const base = choices.find((t) => t.id === selected) ?? primary
  const thrown = base.id.startsWith('throw-')
  const grips = choices.filter((t) => t.id.startsWith('throw-') === thrown)
  const lance = quality(primary.weapon?.id, 'Mounted')
  const options = techniques(s, base, false)
  const situations = circumstances(s, base)
  const reach = forceRange(s, base.weapon?.ammunition?.id)
  const selection = {
    ruling: gm ? ruling : undefined,
    forceInRange: reach > 0 && confirmedReach === reach,
    combat: combat || !!base.weapon || base.id === 'dodge',
    feat: options.includes(feat) ? feat : '',
    context: context.filter((k) => situations.some((x) => x.name === k)),
  }
  const { test, plus, minus, mode: auto, net, fixed } = sheetPlan(s, base, selection)
  const legal = rollOptions(s, net, fixed)
  const mode = manual && legal.includes(manual) ? manual : auto
  const reason = testBlock(s, test, mode, net)
  const useBoard = combat && !!base.weapon
  const skill = cap(test.skill)
  const detail =
    grips.length > 1 && !lance
      ? thrown
        ? '10 yd'
        : quality(test.weapon?.id, 'Piercing with Edge')
          ? 'Piercing with Edge'
          : ''
      : test.detail
  const choose = (next: Test) => {
    if (next === base) return
    setSelected(next.id)
    setManual(undefined)
    setFeat('')
    setContext([])
    confirmReach(0)
  }

  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    el.querySelector<HTMLElement>('.bc-primary:enabled')?.focus({ preventScroll: true })
    return () => el.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={title}
      className="bc-roll"
      onCancel={(e) => {
        e.preventDefault()
        cancel()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          e.preventDefault()
          cancel()
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) cancel()
      }}
    >
      <div className="bc-roll-page">
        <header>
          <div>
            <span className="bc-kicker">
              {soldier}
              {primary.name !== skill && ' · ' + skill}
            </span>
            <h2 id={title}>{primary.name}</h2>
          </div>
          <strong>{test.rating}%</strong>
        </header>
        <div className="bc-roll-body">
          {useBoard ? (
            <p>This soldier is in combat. Choose the target and attack on the encounter board.</p>
          ) : (
            <>
              {choices.some((t) => t.id.startsWith('throw-')) && (
                <div className="bc-modes" role="group" aria-label="Attack">
                  {['Melee', 'Throw'].map((label, i) => {
                    const variants = choices.filter((t) => t.id.startsWith('throw-') === !!i)
                    const next =
                      variants.find((t) => t.weapon?.id === base.weapon?.id) ?? variants[0]
                    return (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={thrown === !!i}
                        onClick={() => choose(next)}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
              )}
              {grips.length > 1 && (
                <div className="bc-modes" role="group" aria-label={lance ? 'Position' : 'Grip'}>
                  {[...grips]
                    .sort((a, b) => Number(twoHanded(a)) - Number(twoHanded(b)))
                    .map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        aria-pressed={base === t}
                        onClick={() => choose(t)}
                      >
                        {lance
                          ? twoHanded(t)
                            ? 'On foot'
                            : 'Mounted'
                          : twoHanded(t)
                            ? 'Two-handed'
                            : 'One-handed'}
                      </button>
                    ))}
                </div>
              )}
              {detail && <div className="bc-roll-detail">{detail}</div>}
              {test.weapon && (
                <div aria-live="polite" className="bc-roll-damage">
                  <div>
                    Hit <b>{sheetDamage(s, test)}</b>
                  </div>
                  <div>
                    Critical <b>{sheetDamage(s, test, true)}</b>
                  </div>
                </div>
              )}
              {options.map((key) => (
                <label className="bc-check" key={key}>
                  <input
                    type="checkbox"
                    checked={selection.feat === key}
                    disabled={s.stress >= 4 && feat !== key}
                    onChange={() => {
                      setManual(undefined)
                      setFeat(feat === key ? '' : key)
                    }}
                  />
                  <span>
                    <b>{key}</b> ·{' '}
                    {key === 'Heft' ? '+1 damage step' : trait(s, key)?.choices.join(' · ')}
                    <small>
                      {s.stress >= 4
                        ? 'Cannot risk stress while Broken.'
                        : 'Risk 1 stress on failure.'}
                    </small>
                  </span>
                </label>
              ))}
              {reach > 0 && (
                <label className="bc-check">
                  <input
                    type="checkbox"
                    checked={selection.forceInRange}
                    onChange={(e) => {
                      setManual(undefined)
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
                      setManual(undefined)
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
              <div className="bc-roll-mod" aria-live="polite">
                <span>{selection.ruling !== undefined ? 'GM override' : 'Modifiers'}</span>
                <b>{modifier(net)}</b>
              </div>
              {selection.ruling === undefined && (plus.length > 0 || minus.length > 0) && (
                <small>
                  {[
                    plus.length && 'Edge from ' + plus.join(', '),
                    minus.length && 'Snag from ' + minus.join(', '),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              )}
              {gm && (
                <details>
                  <summary>GM override</summary>
                  <small>Replace the calculated Edges and Snags for this roll only.</small>
                  <RollRuling
                    label="Net modifier"
                    value={ruling}
                    change={(n) => {
                      setRuling(n)
                      setManual(undefined)
                    }}
                  />
                </details>
              )}
              {legal.length > 1 && (
                <div className="bc-modes" role="group" aria-label="Roll mode">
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
              )}
              {fixed && !selection.feat && !test.id.startsWith('feat-') && (
                <small>
                  {fixed} · {test.take ? 'Take 1 stress.' : 'Risk 1 stress on failure.'}
                </small>
              )}
              {!reason && advice[mode] && <small>{advice[mode]}</small>}
              {activeInjuries(s).includes('Head') && ['lore', 'alertness'].includes(test.skill) && (
                <small>Head injury prevents reading and standing watch.</small>
              )}
              {reason && (
                <div role="alert" className="bc-warning">
                  {reason}
                </div>
              )}
            </>
          )}
        </div>
        <footer>
          <button type="button" onClick={cancel}>
            Cancel
          </button>
          <button
            className="bc-primary"
            type="button"
            disabled={!useBoard && !!reason}
            onClick={() => {
              // Release the top layer before Foundry prompts for dice or a Stubborn retry.
              if (!dialog.current?.open) return
              dialog.current.close()
              submit(test.id, mode, selection)
            }}
          >
            {useBoard ? (
              'Attack on encounter board'
            ) : (
              <>
                <Dices /> Roll {diceCount(mode) === 2 ? '2d100' : 'd100'}
              </>
            )}
          </button>
        </footer>
      </div>
    </dialog>
  )
}
