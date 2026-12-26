// Jump within this sheet only. Do not remount the forms or lose draft choices.
export function SectionLinks({ name, links }: { name: string; links: Record<string, string> }) {
  return (
    <div role="group" aria-label={name} className="bc-jumps">
      {Object.entries(links).map(([label, key]) => (
        <button
          type="button"
          key={key}
          onClick={(event) => {
            const sheet = event.currentTarget.closest('.bc-paper')
            const section = sheet?.querySelector<HTMLElement>('[data-section="' + key + '"]')
            if (!section) return
            section.focus({ preventScroll: true })
            section.scrollIntoView({ block: 'start', inline: 'nearest' })
          }}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
