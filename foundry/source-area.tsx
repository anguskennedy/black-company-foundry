export function SourceArea({
  areas,
  value,
  change,
  disabled,
}: {
  areas: Map<string, string>
  value?: string
  change: (id: string) => void
  disabled?: boolean
}) {
  if (!areas.size && !value) return null
  return (
    <label>
      Energy source · confirm with GM
      <select disabled={disabled} value={value ?? ''} onChange={(e) => change(e.target.value)}>
        <option value="">Check the source location…</option>
        <option value="outside">Outside Dampening</option>
        {[...areas].map(([ref, description], i) => (
          <option key={ref} value={ref}>
            Inside area {i + 1} · {description}
          </option>
        ))}
      </select>
    </label>
  )
}
