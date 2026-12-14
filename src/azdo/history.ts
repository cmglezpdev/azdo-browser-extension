import { EVERY_LINE, unchangedBlocks, type HistoryPart } from '@/domain/blame'
import type { Commit, PullRequest } from '@/domain/model'
import { getFileHistory, getFileText, getMove, getRevisions } from './client'

export interface FileVersion {
  path: string
  commit: string
}

/** Where to read on: further back at the same path, or past the first commit there, if that commit moved the file. */
export type HistoryStep = FileVersion & ({ kind: 'read'; skip: number } | { kind: 'move' })

export interface HistoryPage extends HistoryPart {
  commits: Commit[]
  next: HistoryStep | undefined
}

const BATCH = 50

export const firstStep = ({ path, commit }: FileVersion): HistoryStep => ({ kind: 'read', path, commit, skip: 0 })

export const readStep = (pr: PullRequest, step: HistoryStep) => (step.kind === 'read' ? readBatch(pr, step, step.skip) : readPastMove(pr, step))

async function readBatch(pr: PullRequest, { path, commit }: FileVersion, skip: number): Promise<HistoryPage> {
  // One more than needed, to know whether this batch has the first commit at this path.
  const found = await getFileHistory(pr.repoRef, commit, path, skip, BATCH + 1)
  const commits = found.slice(0, BATCH)
  const revisions = commits.length > 0 ? await getRevisions(pr, path, commits.map(({ id }) => id)) : []
  // Revisions carry no commit id, only their position. A missing one would blame the wrong people.
  if (revisions.length !== commits.length) throw new Error('Azure DevOps has no line history for this file')
  if (found.length > BATCH) return { commits, revisions, mayBeMoved: false, next: { kind: 'read', path, commit, skip: skip + BATCH } }
  const first = commits.at(-1)
  return { commits, revisions, mayBeMoved: Boolean(first), next: first && { kind: 'move', path, commit: first.id } }
}

async function readPastMove(pr: PullRequest, { path, commit }: FileVersion): Promise<HistoryPage> {
  const move = await getMove(pr.repoRef, commit, path)
  if (!move) return { commits: [], revisions: [], mayBeMoved: false, next: undefined }
  const textAt = (version: FileVersion) => getFileText(pr.repoRef, version.commit, version.path)
  const [page, unchanged] = await Promise.all([
    readBatch(pr, move.from, 0),
    move.oldBlob === move.newBlob
      ? EVERY_LINE
      : Promise.all([textAt(move.from), textAt({ path, commit })]).then(([older, newer]) => unchangedBlocks(older, newer)),
  ])
  return { ...page, movedFrom: { blobId: move.oldBlob, unchanged } }
}
