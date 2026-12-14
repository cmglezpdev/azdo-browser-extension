import { useEffect, useMemo } from 'react'
import { useBlame, useOwnership, useStack, type FileVersion } from '@/azdo/queries'
import { Slot, useAnchors, useDomValue } from '@/app/dom'
import { prUrl } from '@/app/route'
import { ATTR, CODE_EDITOR, send } from '@/bridge/protocol'
import type { PullRequest } from '@/domain/model'
import { versionOn } from './lines'

/** Marks the lines that other open PRs brought into this one, and names those PRs above the diff. */
export function OtherPrLines({ pr }: { pr: PullRequest }) {
  const [editor] = useAnchors(`.repos-changes-viewer ${CODE_EDITOR}`)
  const path = useDomValue(() => (editor && versionOn(editor, 'right')?.path) ?? null)
  const commit = useDomValue(() => (editor && versionOn(editor, 'right')?.commit) ?? null)
  const lineCount = useDomValue(() => Number(editor?.getAttribute(ATTR.lineCount) ?? 0))
  const owner = useOwnership(pr.status === 'active' ? pr : undefined)?.files.get(path ?? '')
  if (!editor || !path || !commit || !lineCount || !owner || owner.kind === 'mine') return null
  return <Marks key={`${path}@${commit}`} pr={pr} editor={editor} version={{ path, commit }} lineCount={lineCount} />
}

interface MarksProps {
  pr: PullRequest
  editor: HTMLElement
  version: FileVersion
  lineCount: number
}

function Marks({ pr, editor, version, lineCount }: MarksProps) {
  const ownership = useOwnership(pr)
  const stack = useStack(pr.repoRef)
  const ownCommits = stack?.commits.get(pr.id)?.commits
  // Behind a commit that is already on the target branch there are only older ones, so those lines need no more history.
  const { origins, done } = useBlame(pr, version, lineCount, (lines) => lines.every((line) => line.settled || !ownCommits?.has(line.commitId)), Boolean(ownCommits))
  const linesByPr = useMemo(() => {
    const found = new Map<number, number[]>()
    if (!done || !origins || !ownership) return found
    origins.forEach((origin, index) => {
      const prId = origin.settled ? ownership.otherPrOf(origin.commitId) : null
      if (prId !== null) found.set(prId, [...(found.get(prId) ?? []), index + 1])
    })
    return found
  }, [done, origins, ownership])
  useEffect(() => {
    if (linesByPr.size === 0) return
    send(editor, 'azx:mark-lines', { className: 'azx-other-pr-line', lines: [...linesByPr.values()].flat() })
    return () => void send(editor, 'azx:mark-lines', { className: 'azx-other-pr-line', lines: [] })
  }, [editor, linesByPr])
  const card = editor.closest('.bolt-card-content')
  if (!card || linesByPr.size === 0) return null
  return (
    <Slot anchor={card} place="before" className="azx-other-pr-note">
      {[...linesByPr].map(([prId, lines]) => (
        <span key={prId}>
          {lines.length} {lines.length === 1 ? 'line here comes' : 'lines here come'} from{' '}
          <a className="bolt-link" href={prUrl(pr.repoRef, prId)} target="_blank" rel="noreferrer">
            !{prId} {stack?.prs.get(prId)?.title}
          </a>
        </span>
      ))}
    </Slot>
  )
}
