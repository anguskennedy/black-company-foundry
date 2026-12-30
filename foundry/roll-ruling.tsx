import { modifier } from './play'

const counts = [-3, -2, -1, 0, 1, 2, 3]

export function RollAdjustment({
  value = 0,
  change,
  disabled,
}: {
  value?: number
  change: (n: number) => void
  disabled?: boolean
}) {
  return (
    <label className="bc-adjustment">
      Additional Edges/Snags
      <select value={value} disabled={disabled} onChange={(e) => change(Number(e.target.value))}>
        {counts.map((n) => (
          <option key={n} value={n}>
            {n ? modifier(n) : 'None'}
          </option>
        ))}
      </select>
    </label>
  )
}

export function RollRuling({
  value,
  change,
  label = 'GM ruling',
}: {
  value?: number
  change: (n?: number) => void
  label?: string
}) {
  return (
    <label>
      {label}
      <select
        value={value ?? ''}
        onChange={(e) => change(e.target.value === '' ? undefined : Number(e.target.value))}
      >
        <option value="">Use calculated modifiers</option>
        {counts.map((n) => (
          <option key={n} value={n}>
            {n ? modifier(n) : 'Even'}
          </option>
        ))}
      </select>
    </label>
  )
}
