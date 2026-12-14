import { Icon } from './Icon'

export type TreeMode = 'changes' | 'repository'

const MODES: { mode: TreeMode; label: string; title: string }[] = [
  { mode: 'changes', label: 'Changes', title: 'The files this pull request changes' },
  { mode: 'repository', label: 'Repository', title: 'Every file in the repository at the source commit' },
]

export const ModeSwitch = ({ mode, onChange }: { mode: TreeMode; onChange: (mode: TreeMode) => void }) => (
  <span className="azx-mode-switch" role="group" aria-label="File tree">
    {MODES.map((option) => (
      <button
        key={option.mode}
        type="button"
        title={option.title}
        className="bolt-button enabled bolt-focus-treatment"
        aria-pressed={mode === option.mode}
        onClick={() => onChange(option.mode)}
      >
        {option.label}
      </button>
    ))}
  </span>
)

interface HideToggleProps {
  icon: string
  label: string
  /** What the hidden files are, as in "12 tests hidden". */
  what: string
  title: string
  on: boolean
  hidden: number
  onChange: (on: boolean) => void
}

export const HideToggle = ({ icon, label, what, title, on, hidden, onChange }: HideToggleProps) => (
  <button
    type="button"
    title={title}
    aria-label={label}
    aria-pressed={on}
    className="azx-hide-toggle bolt-button bolt-icon-button enabled bolt-focus-treatment"
    onClick={() => onChange(!on)}
  >
    <Icon name={icon} />
    {on ? (
      <span>
        {hidden} <span className="azx-hide-toggle-label">{what}</span> hidden
      </span>
    ) : (
      <span className="azx-hide-toggle-label">{label}</span>
    )}
  </button>
)
