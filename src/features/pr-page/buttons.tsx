import { useEffect, useRef, useState } from 'react'
import { useToast } from '@/app/toast'
import { Floating } from './Floating'

const TOLD_MS = 1500

/** `copied` is true for a moment after a copy. */
export function useCopy(): { copied: boolean; copy: (text: string) => void } {
  const toast = useToast()
  const [copies, setCopies] = useState(0)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (copies === 0) return
    setCopied(true)
    const timer = setTimeout(() => setCopied(false), TOLD_MS)
    return () => clearTimeout(timer)
  }, [copies])
  const copy = (text: string) =>
    void navigator.clipboard.writeText(text).then(
      () => setCopies((count) => count + 1),
      () => toast({ text: 'The browser did not allow the copy' }),
    )
  return { copied, copy }
}

export const CopiedTip = ({ anchor, text = 'Copied to clipboard!' }: { anchor: Element; text?: string }) => (
  <Floating anchor={anchor} className="azx-tip">
    <div className="bolt-tooltip-content body-m" role="status">
      {text}
    </div>
  </Floating>
)

const LOOKS = { subtle: 'subtle', header: 'bolt-header-command-item-button' }

interface IconButtonProps {
  icon: string
  label: string
  onClick: () => void
  expanded?: boolean
  /** `header` is the gray button at the right of a section title. */
  look?: keyof typeof LOOKS
}

/** The same markup as the icon buttons of Azure DevOps. */
export const IconButton = ({ icon, label, onClick, expanded, look = 'subtle' }: IconButtonProps) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    aria-expanded={expanded}
    className={`bolt-button bolt-icon-button enabled ${LOOKS[look]} icon-only bolt-focus-treatment`}
    onClick={onClick}
  >
    <span className="fluent-icons-enabled">
      <span aria-hidden="true" className={`left-icon flex-noshrink fabric-icon ms-Icon--${icon} medium`} />
    </span>
  </button>
)

export function CopyButton({ label, text }: { label: string; text: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const { copied, copy } = useCopy()
  return (
    <div ref={ref} className="bolt-clipboard-button">
      <IconButton icon="Copy" label={label} onClick={() => copy(text)} />
      {copied && <CopiedTip anchor={ref.current!} />}
    </div>
  )
}
