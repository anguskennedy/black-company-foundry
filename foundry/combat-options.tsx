import { trait } from './traits'
import { quality } from './equipment'
import { canRoll, type Live } from './play'
import type { Enemy } from './enemies'
import type { Move, preview } from './skirmish'

type Props = {
  s: Live
  p: ReturnType<typeof preview>
  m: Move
  update: (patch: Partial<Move>) => void
}

export function AttackOptions({
  s,
  n,
  unhorsed,
  p,
  m,
  update,
}: Props & { n?: Enemy; unhorsed: boolean }) {
  return (
    <>
      {quality(p.attack?.weapon?.id, 'Hooked') && !unhorsed && (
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
              {p.enemyShotBlocked ? 'Called · blocked by enemy Snag' : 'Called · +1, ignore armour'}
            </option>
          </select>
        </label>
      )}
      {((p.attack && n?.slots?.some(Boolean)) ||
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
    </>
  )
}

export function RollOptions({ s, p, m, update, gm }: Props & { gm: boolean }) {
  return (
    <>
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
                  : Math.abs(i) + (i > 0 ? ' Edge' : ' Snag') + (Math.abs(i) > 1 ? 's' : '')}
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
            <input type="checkbox" checked={m.pay} onChange={() => update({ pay: !m.pay })} />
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
            <input type="checkbox" checked={m.edge} onChange={() => update({ edge: !m.edge })} />
            Risk 1 stress for Edge
          </label>
        )}
    </>
  )
}
