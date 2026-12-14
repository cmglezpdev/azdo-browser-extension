import { useRef, type KeyboardEvent } from 'react'
import { Slot } from '@/app/dom'

const ARROWS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 }

interface SectionTabsProps {
  /** The native title of the section. The tabs go under it. */
  title: Element
  hasMore: boolean
  tabs: { id: string; label: string; count: number }[]
  selected: string
  onSelect: (id: string) => void
}

/** The same markup as the tabs that Azure DevOps gives "Assigned to me". */
export function SectionTabs({ title, hasMore, tabs, selected, onSelect }: SectionTabsProps) {
  const ref = useRef<HTMLDivElement>(null)
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      return onSelect(tabs[index]!.id)
    }
    const step = ARROWS[event.key]
    if (!step) return
    event.preventDefault()
    ref.current!.querySelectorAll<HTMLElement>('[role=tab]')[(index + step + tabs.length) % tabs.length]!.focus()
  }
  return (
    <Slot anchor={title} place="after" className={`azx-section-tabs ${hasMore ? 'azx-has-more' : ''}`}>
      <div className="body-m bolt-tabbar flex-row flex-center flex-noshrink bolt-tabbar-grey">
        <div ref={ref} role="tablist" className="bolt-tabbar-tabs flex-grow flex-noshrink bolt-tabs flex-row tall">
          {tabs.map(({ id, label, count }, index) => (
            <div
              key={id}
              role="tab"
              aria-selected={id === selected}
              tabIndex={id === selected ? 0 : -1}
              className={`bolt-tab focus-treatment flex-noshrink ${id === selected ? 'selected' : ''}`}
              onClick={() => onSelect(id)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              <span className="bolt-tab-inner-container">
                <span className="bolt-tab-text" data-content={label}>
                  {label}
                </span>
                <div className="bolt-tab-badge bolt-pill flex-row flex-center standard compact count">
                  <div className="bolt-pill-content text-ellipsis">{count}</div>
                </div>
              </span>
            </div>
          ))}
        </div>
      </div>
    </Slot>
  )
}
