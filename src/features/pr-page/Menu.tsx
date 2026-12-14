import { useEffect, useRef, type ReactNode } from 'react'

export interface MenuEntry {
  id: string
  label: string
  /** Why the entry cannot be used now. */
  disabled?: string
  run: () => void
}

const ARROWS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 }

export function Menu({ label, entries, children }: { label: string; entries: MenuEntry[]; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus({ preventScroll: true })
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
        const items = [...ref.current!.querySelectorAll<HTMLElement>('[role=menuitem]')]
        items[(items.indexOf(document.activeElement as HTMLElement) + step + items.length) % items.length]?.focus()
      }}
    >
      {entries.map(({ id, label: text, disabled, run }) => (
        <button key={id} type="button" role="menuitem" aria-disabled={disabled !== undefined} onClick={() => disabled === undefined && run()}>
          <span>{text}</span>
          {disabled !== undefined && <span className="azx-reason">{disabled}</span>}
        </button>
      ))}
      {children}
    </div>
  )
}
