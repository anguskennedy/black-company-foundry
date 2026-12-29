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
        {[-3, -2, -1, 0, 1, 2, 3].map((n) => (
          <option key={n} value={n}>
            {n === 0
              ? 'Even'
              : Math.abs(n) + (n > 0 ? ' Edge' : ' Snag') + (Math.abs(n) === 1 ? '' : 's')}
          </option>
        ))}
      </select>
    </label>
  )
}
