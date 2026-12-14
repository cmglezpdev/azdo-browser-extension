import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import type { PrRoute } from '@/app/App'
import { Slot } from '@/app/dom'
import { HIDDEN } from '@/app/hiddenRows'
import { useThreads } from '@/azdo/queries'
import { FEED_ROW } from '@/bridge/protocol'
import { excerpt } from '@/domain/excerpt'
import type { Thread } from '@/domain/model'
import { resolvedRuns } from '@/domain/resolvedRuns'
import { authorNames } from '@/domain/threads'
import { FileIcon } from '@/features/file-icons/FileIcon'
import { useAllRows, useFeed, useScrollToThread, type Row } from './feed'
import './resolved-comments.css'

type Ids = ReadonlySet<number>

interface ResolvedRow extends Row {
  card: Element
  thread: Thread
}

/** Folds each resolved comment of the overview to one line, and neighbours to one bar. */
export function ResolvedComments({ route }: { route: PrRoute }) {
  const { repoRef, prId, threadId } = route
  const { data: threads = [], isSuccess } = useThreads(repoRef, prId)
  const feed = useFeed()
  useAllRows()
  const [expanded, setExpanded] = useState<Ids>(new Set())
  /** The threads of the open groups. By thread, so that a group stays open while threads join or leave it. */
  const [opened, setOpened] = useState<Ids>(new Set())

  const threadOf = new Map(threads.map((thread) => [thread.id, thread]))
  const rows = feed.map((row) => {
    const thread = row.threadId === null ? undefined : threadOf.get(row.threadId)
    return { ...row, thread, resolved: row.resolved && thread !== undefined && row.card !== null }
  })
  const runs = resolvedRuns(rows) as ResolvedRow[][]
  const isOpen = (run: ResolvedRow[]) => run.length === 1 || run.some(({ thread }) => opened.has(thread.id))
  const hidden = new Set(runs.filter((run) => !isOpen(run)).flatMap((run) => run.slice(1).map(({ element }) => element)))

  useEffect(() => {
    if (threadId === null) return
    setExpanded((ids) => new Set(ids).add(threadId))
    setOpened((ids) => new Set(ids).add(threadId))
  }, [threadId])

  useEffect(() => {
    // A comment that is active again folds when it is resolved again.
    const active = feed.flatMap((row) => (row.threadId !== null && !row.resolved && expanded.has(row.threadId) ? [row.threadId] : []))
    if (active.length > 0) setExpanded(toggle(expanded, active, false))
    const joined = runs.filter((run) => run.length > 1 && isOpen(run)).flatMap(idsOf).filter((id) => !opened.has(id))
    if (joined.length > 0) setOpened(toggle(opened, joined, true))
  })

  useLayoutEffect(() => {
    for (const { element } of feed) element.toggleAttribute(HIDDEN, hidden.has(element))
  })
  useScrollToThread(isSuccess ? threadId : null, feed)
  useEffect(() => () => document.querySelectorAll(`${FEED_ROW}[${HIDDEN}]`).forEach((row) => row.removeAttribute(HIDDEN)), [])

  const names = authorNames(threads)
  return runs.flatMap((run) => [
    run.length > 1 && (
      <GroupBar key={`group-${run[0]!.thread.id}`} run={run} open={isOpen(run)} onToggle={(open) => setOpened(toggle(opened, idsOf(run), open))} />
    ),
    ...run.map(({ card, thread }, index) => (
      <Slot key={thread.id} anchor={card} place="prepend" className={`azx-resolved ${isOpen(run) && index < run.length - 1 ? 'azx-resolved-tight' : ''}`}>
        <Toggle open={expanded.has(thread.id)} onToggle={(open) => setExpanded(toggle(expanded, [thread.id], open))}>
          <Summary thread={thread} names={names} open={expanded.has(thread.id)} />
        </Toggle>
      </Slot>
    )),
  ])
}

const idsOf = (run: ResolvedRow[]) => run.map(({ thread }) => thread.id)

function toggle(ids: Ids, changed: number[], on: boolean): Ids {
  const next = new Set(ids)
  for (const id of changed) on ? next.add(id) : next.delete(id)
  return next
}

function Toggle({ open, onToggle, children }: { open: boolean; onToggle: (open: boolean) => void; children: ReactNode }) {
  return (
    <button type="button" className="azx-resolved-toggle bolt-focus-treatment" aria-expanded={open} onClick={() => onToggle(!open)}>
      <span className="fluent-icons-enabled">
        <span aria-hidden="true" className={`flex-noshrink fabric-icon ms-Icon--${open ? 'ChevronDownMed' : 'ChevronRightMed'} small`} />
      </span>
      {children}
    </button>
  )
}

function Summary({ thread: { file, comments }, names, open }: { thread: Thread; names: ReadonlyMap<string, string>; open: boolean }) {
  const [{ author, text }] = comments
  return (
    <span className={open ? 'screen-reader-only' : 'azx-resolved-summary'}>
      {file && <FileIcon path={file.path} kind="file" />}
      <strong>{file ? fileName(file.path) : author.name}</strong>{' '}
      <span className="azx-resolved-detail">{file ? `${file.path}${file.line === null ? '' : `:${file.line}`}` : excerpt(text, names)}</span>
    </span>
  )
}

const fileName = (path: string) => path.split('/').pop()!

function GroupBar({ run, open, onToggle }: { run: ResolvedRow[]; open: boolean; onToggle: (open: boolean) => void }) {
  const files = new Set(run.flatMap(({ thread }) => (thread.file ? [fileName(thread.file.path)] : [])))
  return (
    <Slot anchor={run[0]!.card} place="before" className="azx-resolved-group">
      <Toggle open={open} onToggle={onToggle}>
        <span className="azx-resolved-summary">
          <strong>{run.length} resolved comments</strong>{' '}
          <span className="azx-resolved-detail">{[...files].join(', ')}</span>
        </span>
      </Toggle>
    </Slot>
  )
}
