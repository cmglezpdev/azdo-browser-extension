import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const GAP = 2
const EDGE = 8

interface FloatingProps {
  anchor: Element
  align?: 'start' | 'end'
  className?: string
  children: ReactNode
}

/** A box under `anchor`, drawn over the page so that no card cuts it off. Follows the anchor as the page scrolls. */
export function Floating({ anchor, align = 'start', className = '', children }: FloatingProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    const box = ref.current!
    const update = () => {
      const at = anchor.getBoundingClientRect()
      const left = align === 'start' ? at.left : at.right - box.offsetWidth
      const fitsBelow = at.bottom + GAP + box.offsetHeight <= innerHeight - EDGE
      const top = fitsBelow || at.top < box.offsetHeight + GAP + EDGE ? at.bottom + GAP : at.top - GAP - box.offsetHeight
      setPlace({ left: Math.max(EDGE, Math.min(left, innerWidth - box.offsetWidth - EDGE)), top })
    }
    update()
    const resized = new ResizeObserver(update)
    resized.observe(box)
    addEventListener('scroll', update, true)
    addEventListener('resize', update)
    return () => {
      resized.disconnect()
      removeEventListener('scroll', update, true)
      removeEventListener('resize', update)
    }
  }, [anchor, align])

  return createPortal(
    <div ref={ref} className={`azx azx-floating ${className}`} style={place ?? { left: 0, top: 0, opacity: 0 }}>
      {children}
    </div>,
    document.body,
  )
}

interface PopoverProps extends FloatingProps {
  label: string
  onClose: () => void
}

/** A `Floating` that a click outside or Escape closes. Escape gives the focus back to the button that opened it. */
export function Popover({ anchor, label, onClose, className = '', children, ...rest }: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useEffectEvent(onClose)

  useEffect(() => {
    const onPointerDown = (event: Event) => {
      const target = event.target as Node
      if (!ref.current?.contains(target) && !anchor.contains(target)) close()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [anchor])

  return (
    <Floating anchor={anchor} className={`azx-popover ${className}`} {...rest}>
      <div
        ref={ref}
        role="dialog"
        aria-label={label}
        onKeyDown={(event) => {
          // The page has shortcuts of its own for single letters.
          event.stopPropagation()
          if (event.key !== 'Escape') return
          onClose()
          anchor.querySelector('button')?.focus()
        }}
      >
        {children}
      </div>
    </Floating>
  )
}
