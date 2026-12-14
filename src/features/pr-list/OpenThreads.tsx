import { useState } from 'react'
import { Slot } from '@/app/dom'
import { prUrl } from '@/app/route'
import { useThreads } from '@/azdo/queries'
import { excerpt } from '@/domain/excerpt'
import type { Person, RepoRef, Thread } from '@/domain/model'
import { authorNames, groupByAuthor, isOpen, type AuthorGroup } from '@/domain/threads'
import { age } from './age'
import { HoverCard } from './HoverCard'
import { useRowPrId } from './row'

interface Viewer {
  repoRef: RepoRef
  meId: string | null
  bots: string[]
  preview: boolean
}

export function OpenThreads({ count, ...viewer }: Viewer & { count: HTMLElement }) {
  const prId = useRowPrId(count)
  return prId === null ? null : <RowThreads key={prId} count={count} prId={prId} {...viewer} />
}

const MAX_AUTHORS = 3

function RowThreads({ count, prId, repoRef, meId, bots, preview }: Viewer & { count: HTMLElement; prId: number }) {
  const { data: threads = [] } = useThreads(repoRef, prId)
  const [button, setButton] = useState<HTMLElement | null>(null)
  const [expanded, setExpanded] = useState(false)
  const open = threads.filter(isOpen)
  const cell = count.closest('[role="gridcell"]')
  const content = count.closest('.bolt-table-cell-content')
  if (open.length === 0 || !cell || !content) return null

  const groups = groupByAuthor(open, meId, bots)
  const shown = groups.length > MAX_AUTHORS ? groups.slice(0, MAX_AUTHORS - 1) : groups
  const names = authorNames(threads)
  const label = `Open comments: ${groups.map((group) => `${groupName(group)} ${group.threads.length}`).join(', ')}`
  const authors = (
    <>
      {shown.map((group) => (
        <span key={group.person.id} className="azx-author" data-kind={group.kind}>
          <GroupIcon group={group} size={16} />
          {group.threads.length}
        </span>
      ))}
      {shown.length < groups.length && <span className="azx-author">+{groups.length - shown.length}</span>}
    </>
  )
  return (
    <>
      <Slot anchor={content} place="append" className="azx-open-threads">
        {preview ? (
          <button ref={setButton} type="button" className="azx-authors" aria-haspopup="dialog" aria-expanded={expanded} aria-label={label}>
            {authors}
          </button>
        ) : (
          <span role="img" className="azx-authors" aria-label={label}>
            {authors}
          </span>
        )}
      </Slot>
      {button && (
        <HoverCard
          area={cell}
          source={button}
          role="dialog"
          label={`Open comments on pull request ${prId}`}
          className="azx-threads-card"
          onOpenChange={setExpanded}
        >
          {groups.map((group) => (
            <section key={group.person.id} data-kind={group.kind}>
              <h3 className="azx-threads-author">
                <GroupIcon group={group} size={20} />
                <span className="azx-threads-name">{groupName(group)}</span>
                <span className="azx-threads-count">{group.threads.length}</span>
              </h3>
              <ul>
                {group.threads.map((thread) => (
                  <li key={thread.id}>
                    <ThreadLink thread={thread} names={names} href={`${prUrl(repoRef, prId)}?discussionId=${thread.id}`} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </HoverCard>
      )}
    </>
  )
}

const groupName = (group: AuthorGroup) => (group.kind === 'me' ? 'Your notes' : group.person.name)

function ThreadLink({ thread, names, href }: { thread: Thread; names: ReadonlyMap<string, string>; href: string }) {
  const [{ text, date }] = thread.comments
  return (
    <a className="azx-thread" href={href}>
      <span className="azx-thread-text">{excerpt(text, names) || 'No text'}</span>
      <span className="azx-thread-meta">
        {thread.file && (
          <span className="azx-thread-file" title={thread.file.path}>
            {thread.file.path.split('/').pop()}
            {thread.file.line !== null && `:${thread.file.line}`}
          </span>
        )}
        <time dateTime={date} title={new Date(date).toLocaleString()}>
          {age(date)}
        </time>
      </span>
    </a>
  )
}

const GroupIcon = ({ group, size }: { group: AuthorGroup; size: number }) =>
  group.kind === 'me' ? <NoteIcon size={size} /> : <Avatar person={group.person} size={size} />

function Avatar({ person, size }: { person: Person; size: number }) {
  const [broken, setBroken] = useState(false)
  const style = { width: size, height: size, fontSize: size * 0.5 }
  if (person.avatarUrl && !broken) {
    return <img className="azx-avatar" src={person.avatarUrl} alt="" style={style} onError={() => setBroken(true)} />
  }
  return (
    <span className="azx-avatar" aria-hidden="true" style={style}>
      {initials(person.name)}
    </span>
  )
}

function initials(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  return [words[0], words.length > 1 ? words.at(-1) : undefined].map((word) => word?.[0]?.toUpperCase() ?? '').join('')
}

const NoteIcon = ({ size }: { size: number }) => (
  <svg className="azx-note-icon" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.5 2.5h9a1 1 0 0 1 1 1v6l-4 4h-6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Z" />
    <path d="M13.5 9.5h-3a1 1 0 0 0-1 1v3M5 5.5h6M5 8h3" strokeLinecap="round" />
  </svg>
)
