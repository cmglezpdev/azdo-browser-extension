/** Hides a row of a native list. React owns the row, so features only set this attribute, and CSS does the rest. */
export const HIDDEN = 'data-azx-hidden'

const STEP = { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' } as const

/** Native lists move focus one row at a time and get stuck before a hidden one. Returns a function that stops this. */
export function skipHiddenRows(list: string): () => void {
  const rows = `${list} [role=row]`
  const onKeyDown = (event: KeyboardEvent) => {
    const direction = STEP[event.key as keyof typeof STEP]
    if (!direction) return
    const target = event.target as Element
    const row = target.closest(rows)
    // With the focus on the list itself, the arrow down goes to its first row.
    const fromList = target.matches(list) && event.key === 'ArrowDown' ? target.querySelector(rows) : null
    let next = row ? row[direction] : fromList
    if (!next?.hasAttribute(HIDDEN)) return
    event.preventDefault()
    event.stopPropagation()
    while (next?.hasAttribute(HIDDEN)) next = next[direction]
    if (next?.matches(rows)) (next as HTMLElement).focus()
  }
  document.addEventListener('keydown', onKeyDown, true)
  return () => document.removeEventListener('keydown', onKeyDown, true)
}
