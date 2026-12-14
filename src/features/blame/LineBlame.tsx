import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useBlame, useOwnership, usePrCommits, useStack } from '@/azdo/queries'
import { Slot } from '@/app/dom'
import { prUrl, repoUrl } from '@/app/route'
import type { Commit, PullRequest } from '@/domain/model'
import { isOld, relativeAge } from './age'
import { boxOf, isSameVersion, versionOn, type LineRef } from './lines'

const LOADING = 'Loading blame…'

export function LineBlame({ pr, line }: { pr: PullRequest; line: LineRef }) {
  const onScreen = useIsOnScreen(line)
  const blame = useBlame(pr, line.version, line.line, (origins) => origins[line.line - 1]!.settled, onScreen)
  if (!onScreen) return null
  const origin = blame.origins?.[line.line - 1]
  const commit = origin?.settled ? blame.commits.get(origin.commitId) : undefined
  return (
    <AtLine line={line}>
      {commit ? (
        <CommitNote pr={pr} commit={commit} isFirst={commit.id === blame.firstCommit} />
      ) : blame.error ? (
        <button type="button" className="azx-blame-note" onClick={blame.retry}>
          Could not load blame. {blame.error.message}. Click to retry.
        </button>
      ) : (
        <span className="azx-blame-note">{blame.done ? 'Azure DevOps has no history for this line' : LOADING}</span>
      )}
    </AtLine>
  )
}

export const LoadingLine = ({ line }: { line: LineRef }) => (
  <AtLine line={line}>
    <span className="azx-blame-note">{LOADING}</span>
  </AtLine>
)

/** False once the container shows another version of the file, or another file. */
function useIsOnScreen({ container, side, version }: LineRef): boolean {
  const watch = useCallback(
    (onChange: () => void) => {
      const observer = new MutationObserver(onChange)
      observer.observe(container, { attributes: true })
      return () => observer.disconnect()
    },
    [container],
  )
  return useSyncExternalStore(watch, () => isSameVersion(version, versionOn(container, side)))
}

function AtLine({ line, children }: { line: LineRef; children: ReactNode }) {
  if (line.place.kind === 'row') {
    return (
      <Slot anchor={line.place.content} place="append" className="azx-blame-row">
        {children}
      </Slot>
    )
  }
  return (
    <AtMonacoLine line={line} editor={line.place.editor}>
      {children}
    </AtMonacoLine>
  )
}

const GAP_PX = 24
const SCROLLBAR_PX = 14
/** With less of the width than this left after the code, the note goes over the end of the visible line instead. */
const MIN_ROOM = 0.5
const PINNED_WIDTH = 0.75

/** Keeps its child at the end of a line while Monaco scrolls, resizes and redraws. */
function AtMonacoLine({ line, editor, children }: { line: LineRef; editor: HTMLElement; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null)
  const content = editor.querySelector('.lines-content')
  useLayoutEffect(() => {
    const note = ref.current
    const viewport = editor.querySelector('.editor-scrollable')
    const numbers = editor.querySelector('.margin-view-overlays')
    if (!note || !viewport || !numbers || !content) return
    const place = () => {
      const box = boxOf(editor, line)
      note.hidden = box === null
      if (box === null || box === 'offscreen') return
      const origin = content.getBoundingClientRect().left
      const view = viewport.getBoundingClientRect()
      const end = view.right - SCROLLBAR_PX
      const room = end - box.text.right - GAP_PX
      note.style.top = `${box.top}px`
      note.style.height = note.style.lineHeight = `${box.height}px`
      note.style.maxWidth = ''
      const pinned = note.offsetWidth > room && room < view.width * MIN_ROOM
      note.style.maxWidth = `${pinned ? view.width * PINNED_WIDTH : Math.min(room, view.width)}px`
      note.style.left = `${pinned ? end - origin - note.offsetWidth : box.text.right - origin + GAP_PX}px`
      note.classList.toggle('azx-blame-pinned', pinned)
    }
    place()
    const moves = new MutationObserver(place)
    moves.observe(content, { attributeFilter: ['style'] })
    moves.observe(numbers, { attributeFilter: ['style'], childList: true, subtree: true })
    const resizes = new ResizeObserver(place)
    resizes.observe(viewport)
    return () => {
      moves.disconnect()
      resizes.disconnect()
    }
  })
  if (!content) return null
  return (
    <Slot anchor={content} place="append">
      <span ref={ref} className="azx-blame-line">
        {children}
      </span>
    </Slot>
  )
}

type Origin = { kind: 'this-pr' } | { kind: 'other-pr'; prId: number; title: string | null } | null

/** The PR that a commit came through. Null when nothing cheap says so. */
function useOriginPr(pr: PullRequest, commit: Commit): Origin {
  const isActive = pr.status === 'active'
  const ownCommits = usePrCommits(pr)
  const stack = useStack(pr.repoRef, isActive)
  const ownership = useOwnership(isActive ? pr : undefined)
  const merged = /^Merged PR (\d+)(?:: (.*))?/.exec(commit.message)
  if (merged) return { kind: 'other-pr', prId: Number(merged[1]), title: merged[2] ?? null }
  const other = ownership?.otherPrOf(commit.id) ?? null
  if (other !== null) return { kind: 'other-pr', prId: other, title: stack?.prs.get(other)?.title ?? null }
  return ownCommits?.commits.has(commit.id) && (ownership || !isActive) ? { kind: 'this-pr' } : null
}

const OPEN_MS = 200
const CLOSE_MS = 250

function CommitNote({ pr, commit, isFirst }: { pr: PullRequest; commit: Commit; isFirst: boolean }) {
  const origin = useOriginPr(pr, commit)
  const button = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [open, setOpen] = useState(false)
  const toggle = (next: boolean, delay = 0) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setOpen(next), delay)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (!open) return
    const onScroll = (event: Event) => card.current?.contains(event.target as Node) || setOpen(false)
    document.addEventListener('wheel', onScroll, { capture: true, passive: true })
    document.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('wheel', onScroll, true)
      document.removeEventListener('scroll', onScroll, true)
    }
  }, [open])
  const leave = (event: React.FocusEvent) => {
    const next = event.relatedTarget as Node | null
    if (!card.current?.contains(next) && next !== button.current) toggle(false)
  }
  const [subject = '', ...body] = commit.message.split('\n')
  const age = relativeAge(commit.date)
  return (
    <>
      <button
        ref={button}
        type="button"
        className="azx-blame-note"
        aria-haspopup="dialog"
        aria-expanded={open}
        // Not onMouseEnter: the note often appears under a pointer that is still resting where it clicked.
        onMouseMove={() => open || toggle(true, OPEN_MS)}
        onMouseLeave={() => toggle(false, CLOSE_MS)}
        onFocus={() => toggle(true)}
        onBlur={leave}
        onClick={() => toggle(true)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') toggle(false)
          if (event.key !== 'Tab' || event.shiftKey || !open) return
          event.preventDefault()
          card.current?.querySelector('a')?.focus()
        }}
      >
        {origin?.kind === 'this-pr' && <span className="azx-blame-tag azx-blame-mine">This PR</span>}
        {origin?.kind === 'other-pr' && <span className="azx-blame-tag">!{origin.prId}</span>}
        {commit.author}, <span className={isOld(commit.date) ? 'azx-blame-old' : undefined}>{age}</span> · {subject}
      </button>
      {open &&
        createPortal(
          <div
            ref={(element) => {
              card.current = element
              if (element && button.current) putNextTo(button.current, element)
            }}
            role="dialog"
            aria-label="Commit that last changed this line"
            className="azx azx-popover azx-blame-card"
            onMouseEnter={() => toggle(true)}
            onMouseLeave={() => toggle(false, CLOSE_MS)}
            onBlur={leave}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return
              button.current?.focus()
              toggle(false)
            }}
          >
            <div className="azx-blame-subject">{subject}</div>
            {body.length > 0 && <div className="azx-blame-body custom-scrollbar">{body.join('\n').trim()}</div>}
            <div className="azx-blame-author">
              {commit.author}, <span className={isOld(commit.date) ? 'azx-blame-old' : undefined}>{age}</span>
              <time dateTime={commit.date}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(commit.date))}</time>
            </div>
            <div className="azx-blame-links">
              <a className="bolt-link" href={`${repoUrl(pr.repoRef)}/commit/${commit.id}`} target="_blank" rel="noreferrer">
                Commit {commit.id.slice(0, 8)}
              </a>
              {origin?.kind === 'this-pr' && <span>Added by this PR</span>}
              {origin?.kind === 'other-pr' && (
                <a className="bolt-link" href={prUrl(pr.repoRef, origin.prId)} target="_blank" rel="noreferrer">
                  !{origin.prId} {origin.title}
                </a>
              )}
            </div>
            {isFirst && <div className="azx-blame-hint">The file's history starts at this commit. A line copied from another file can be older.</div>}
          </div>,
          document.body,
        )}
    </>
  )
}

const MARGIN_PX = 8

function putNextTo(anchor: Element, card: HTMLElement) {
  const at = anchor.getBoundingClientRect()
  const { offsetWidth: width, offsetHeight: height } = card
  const below = at.bottom + height + MARGIN_PX < window.innerHeight
  card.style.top = `${below ? at.bottom + 2 : Math.max(MARGIN_PX, at.top - height - 2)}px`
  card.style.left = `${Math.max(MARGIN_PX, Math.min(at.left, window.innerWidth - width - MARGIN_PX))}px`
}
