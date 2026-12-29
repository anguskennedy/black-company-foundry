import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'

type Props = {
  className: string
  kicker: string
  title: string
  badge?: ReactNode
  children: ReactNode
  action: ReactNode
  disabled: boolean
  cancel: () => void
  confirm: () => void
}

export function SheetDialog({
  className,
  kicker,
  title,
  badge,
  children,
  action,
  disabled,
  cancel,
  confirm,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    // A ready roll can be confirmed immediately. Otherwise focus the first field.
    el.querySelector<HTMLElement>('[data-dialog-focus], .bc-primary:enabled')?.focus({
      preventScroll: true,
    })
    return () => el.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      className={'bc-dialog ' + className}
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
      <div className="bc-dialog-page">
        <header>
          <div>
            <span className="bc-kicker">{kicker}</span>
            <h2 id={heading}>{title}</h2>
          </div>
          {badge}
        </header>
        <div className="bc-dialog-body">{children}</div>
        <footer>
          <button type="button" onClick={cancel}>
            Cancel
          </button>
          <button
            className="bc-primary"
            type="button"
            disabled={disabled}
            onClick={() => {
              // Release the top layer before Foundry opens any follow-up prompts.
              if (!dialog.current?.open) return
              dialog.current.close()
              confirm()
            }}
          >
            {action}
          </button>
        </footer>
      </div>
    </dialog>
  )
}
