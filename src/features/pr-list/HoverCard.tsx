import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

const OPEN_DELAY = 150
/** Long enough to move the pointer from the area into the card. */
const CLOSE_DELAY = 200
const IN_USE = ':hover, :focus-visible, :has(:focus-visible)'

interface HoverCardProps {
  /** The pointer or keyboard focus in here opens the card. */
  area: Element
  /** The card sits next to this element, and Tab moves from it into the card. */
  source: HTMLElement
  className: string
  role: 'dialog' | 'tooltip'
  label?: string
  onOpenChange?: (open: boolean) => void
  children: ReactNode
}

/** A card in the browser's top layer, so the table cannot clip it. Escape and a click elsewhere close it. */
export function HoverCard({ area, source, className, role, label, onOpenChange, children }: HoverCardProps) {
  const [open, setOpen] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const settle = useRef<(delay: number) => void>(() => {})
  const dismissed = useRef(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    settle.current = (delay) => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        const inUse = [area, card.current].some((element) => element?.matches(IN_USE))
        if (!inUse) dismissed.current = false
        setOpen(inUse && !dismissed.current)
      }, delay)
    }
    const enter = () => settle.current(OPEN_DELAY)
    const leave = () => settle.current(CLOSE_DELAY)
    const focus = () => settle.current(0)
    const pressKey = (event: Event) => {
      if ((event as MouseEvent).detail > 0) return
      dismissed.current = false
      settle.current(0)
    }
    const handlers = { pointerenter: enter, pointerleave: leave, focusin: focus, focusout: leave }
    for (const [type, handler] of Object.entries(handlers)) area.addEventListener(type, handler)
    source.addEventListener('click', pressKey)
    if (area.matches(IN_USE)) enter()
    return () => {
      clearTimeout(timer)
      for (const [type, handler] of Object.entries(handlers)) area.removeEventListener(type, handler)
      source.removeEventListener('click', pressKey)
    }
  }, [area, source])

  useLayoutEffect(() => {
    if (open) card.current?.showPopover({ source })
    onOpenChange?.(open)
  }, [open, source])

  if (!open) return null
  return (
    <div
      ref={card}
      popover="auto"
      role={role}
      aria-label={label}
      className={`azx-card ${className}`}
      onPointerLeave={() => settle.current(CLOSE_DELAY)}
      onBlur={() => settle.current(CLOSE_DELAY)}
      onBeforeToggle={(event) => {
        if (event.newState === 'closed') dismissed.current = true
      }}
      onToggle={(event) => {
        if (event.newState !== 'closed') return
        setOpen(false)
        settle.current(CLOSE_DELAY)
      }}
    >
      {children}
    </div>
  )
}
