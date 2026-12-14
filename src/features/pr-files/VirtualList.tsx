import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

const OVERSCAN = 8

interface VirtualListProps {
  count: number
  rowHeight: number
  /** Kept in view when it changes. */
  active: number
  renderRow: (index: number) => ReactNode
  role: string
  id: string
  label: string
}

/** Draws only the rows on screen. Every row has the same height. */
export function VirtualList({ count, rowHeight, active, renderRow, role, id, label }: VirtualListProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ top: 0, height: 0 })

  useLayoutEffect(() => {
    const element = scroller.current!
    const measure = () => setView({ top: element.scrollTop, height: element.clientHeight })
    const size = new ResizeObserver(measure)
    size.observe(element)
    element.addEventListener('scroll', measure, { passive: true })
    measure()
    return () => {
      size.disconnect()
      element.removeEventListener('scroll', measure)
    }
  }, [])

  useLayoutEffect(() => {
    const element = scroller.current!
    const top = active * rowHeight
    const over = element.scrollTop - top
    const under = top + rowHeight - (element.scrollTop + element.clientHeight)
    const off = Math.max(over, under)
    if (off <= 0) return
    if (off > 2 * rowHeight) element.scrollTop = top - element.clientHeight / 2
    else element.scrollTop += over > 0 ? -over : under
  }, [active, rowHeight, view.height])

  const first = Math.max(0, Math.floor(view.top / rowHeight) - OVERSCAN)
  const last = Math.min(count, Math.ceil((view.top + view.height) / rowHeight) + OVERSCAN)
  return (
    <div ref={scroller} className="azx-virtual-list custom-scrollbar">
      <div role={role} id={id} aria-label={label} style={{ height: count * rowHeight }}>
        <div style={{ transform: `translateY(${first * rowHeight}px)` }}>
          {Array.from({ length: Math.max(0, last - first) }, (_, offset) => renderRow(first + offset))}
        </div>
      </div>
    </div>
  )
}
