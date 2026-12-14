import { useEffect, useRef, type ReactNode } from 'react'

export interface MenuEntry {
  id: string
  label: string
  /** Why the entry cannot be used now. */
  disabled?: string
  /** Set when the entry is a choice that can be on or off. */
  checked?: boolean
  run: () => void
}

const ITEMS = '[role^=menuitem]'
const ARROWS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 }

export function Menu({ label, entries, children }: { label: string; entries: MenuEntry[]; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>(ITEMS)?.focus({ preventScroll: true })
  }, [])
  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      className="azx-menu"
      onKeyDown={(event) => {
        const step = ARROWS[event.key]
        if (!step) return
        event.preventDefault()
        const items = [...ref.current!.querySelectorAll<HTMLElement>(ITEMS)]
        items[(items.indexOf(document.activeElement as HTMLElement) + step + items.length) % items.length]?.focus()
      }}
    >
      {entries.map(({ id, label: text, disabled, checked, run }) => (
        <button
          key={id}
          type="button"
          role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
          aria-checked={checked}
          aria-disabled={disabled !== undefined}
          onClick={() => disabled === undefined && run()}
        >
          {checked && (
            <span className="azx-check fluent-icons-enabled" aria-hidden="true">
              <span className="fabric-icon ms-Icon--CheckMark" />
            </span>
          )}
          <span>{text}</span>
          {disabled !== undefined && <span className="azx-reason">{disabled}</span>}
        </button>
      ))}
      {children}
    </div>
  )
}
