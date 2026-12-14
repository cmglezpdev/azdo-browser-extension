import { useEffect, useRef, useState } from 'react'
import { onDomChange, useAnchors } from '@/app/dom'
import { ATTR, FEED, FEED_ROW, send } from '@/bridge/protocol'
import type { FeedRow } from '@/domain/resolvedRuns'

export interface Row extends FeedRow {
  element: Element
  /** Azure DevOps draws another card when it loads the comment. */
  card: Element | null
  /** A `Push` as JSON, or null when the row is not one. */
  push: string | null
}

const readFeed = (): Row[] =>
  [...document.querySelectorAll(FEED_ROW)].map((element) => {
    const id = element.getAttribute(ATTR.thread)
    return {
      element,
      card: element.querySelector('.bolt-card'),
      threadId: id === null ? null : Number(id),
      resolved: element.hasAttribute(ATTR.isResolved),
      push: element.getAttribute(ATTR.push),
    }
  })

const isSame = (a: Row[], b: Row[]) =>
  a.length === b.length && a.every((row, index) => (Object.keys(row) as (keyof Row)[]).every((key) => row[key] === b[index]![key]))

/** The rows of the overview's feed now. */
export function useFeed(): Row[] {
  const [rows, setRows] = useState<Row[]>([])
  useEffect(() => {
    const read = () =>
      setRows((previous) => {
        const next = readFeed()
        return isSame(previous, next) ? previous : next
      })
    read()
    return onDomChange(read)
  }, [])
  return rows
}

/**
 * In a long feed the page draws only the rows near the window, and leaves space for the rest as if each were a
 * tall card. Folded rows are not, and a run can be longer than what it draws.
 */
export function useAllRows() {
  const [feed] = useAnchors(FEED)
  useEffect(() => {
    if (!feed) return
    send(feed, 'azx:draw-all-rows', null)
    return () => void send(feed, 'azx:draw-rows-in-view', null)
  }, [feed])
}

/** Azure DevOps scrolls to the comment in a link before the ones above it fold, so this does it again after. */
export function useScrollToThread(threadId: number | null, feed: Row[]) {
  const row = threadId === null ? undefined : feed.find((other) => other.threadId === threadId)?.element
  const done = useRef<number | null>(null)
  useEffect(() => {
    if (!row || done.current === threadId) return
    done.current = threadId
    row.scrollIntoView()
  }, [row, threadId])
}
