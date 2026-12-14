import { useRef, useState } from 'react'
import { Popover } from '@/features/pr-page/Floating'
import { Menu, type MenuEntry } from '@/features/pr-page/Menu'

interface FilterItemProps<T> {
  label: string
  options: { value: T; label: string }[]
  selected: T[]
  onChange: (selected: T[]) => void
  /** Lets the user pick several. */
  multiple?: boolean
  /** Shown in the menu when there is nothing to pick. */
  empty?: string
}

/** One field of the filter bar, after the native Target branch. */
export function FilterItem<T extends string | boolean>({ label, options, selected, onChange, multiple = false, empty }: FilterItemProps<T>) {
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const choice = options
    .filter(({ value }) => selected.includes(value))
    .map((option) => option.label)
    .join(', ')
  const close = () => {
    setOpen(false)
    ref.current?.querySelector('button')?.focus()
  }
  const pick = (value: T) => {
    if (multiple) return onChange(selected.includes(value) ? selected.filter((other) => other !== value) : [...selected, value])
    onChange([value])
    close()
  }
  const clear: MenuEntry = {
    id: 'clear',
    label: 'Clear selection',
    run: () => {
      onChange([])
      close()
    },
  }
  return (
    <div ref={ref} className="azx-filter-item">
      <button
        type="button"
        className="bolt-focus-treatment"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={choice ? `${label}: ${choice}` : label}
        data-set={choice !== ''}
        title={choice || undefined}
        onClick={() => setOpen(!open)}
      >
        <span className="text-ellipsis">{choice || label}</span>
        <span className="fluent-icons-enabled">
          <span aria-hidden="true" className="flex-noshrink fabric-icon ms-Icon--ChevronDownMed small" />
        </span>
      </button>
      {open && (
        <Popover anchor={ref.current!} label={label} className="azx-menu-popover azx-filter-menu" onClose={() => setOpen(false)}>
          {options.length === 0 ? (
            <p className="azx-note">{empty}</p>
          ) : (
            <Menu
              label={label}
              entries={[
                ...options.map((option) => ({
                  id: String(option.value),
                  label: option.label,
                  checked: selected.includes(option.value),
                  run: () => pick(option.value),
                })),
                ...(choice ? [clear] : []),
              ]}
            />
          )}
        </Popover>
      )}
    </div>
  )
}
