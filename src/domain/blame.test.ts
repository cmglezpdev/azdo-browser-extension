import { expect, test } from 'vitest'
import { computeBlame, joinHistory, traceLines, unchangedBlocks, type Revision } from './blame'

const created: Revision = { commitId: 'created', blobId: 'v1', parents: [{ blobId: null, unchanged: [] }] }

test('gives each line the commit that last changed it', () => {
  // v1: a b c. v2 inserts a line after a. v3 rewrites the last line.
  const v2: Revision = {
    commitId: 'inserted',
    blobId: 'v2',
    parents: [{ blobId: 'v1', unchanged: [{ parentLine: 1, line: 1, count: 1 }, { parentLine: 2, line: 3, count: 2 }] }],
  }
  const v3: Revision = { commitId: 'rewrote', blobId: 'v3', parents: [{ blobId: 'v2', unchanged: [{ parentLine: 1, line: 1, count: 3 }] }] }
  expect(computeBlame([v3, v2, created], 4)).toEqual({ lines: ['created', 'inserted', 'created', 'rewrote'], incomplete: false })
})

test('follows a merge commit into the parent that the line came from', () => {
  const merge: Revision = {
    commitId: 'merge',
    blobId: 'm',
    parents: [
      { blobId: 'v1', unchanged: [{ parentLine: 1, line: 1, count: 1 }] },
      { blobId: 'side', unchanged: [{ parentLine: 1, line: 1, count: 2 }] },
    ],
  }
  const side: Revision = { commitId: 'side', blobId: 'side', parents: [{ blobId: 'v1', unchanged: [{ parentLine: 1, line: 1, count: 1 }] }] }
  expect(computeBlame([merge, side, created], 2).lines).toEqual(['created', 'side'])
})

test('says when the history ran out before the line did', () => {
  const recent: Revision = { commitId: 'recent', blobId: 'v9', parents: [{ blobId: 'v8', unchanged: [{ parentLine: 1, line: 1, count: 1 }] }] }
  expect(computeBlame([recent], 2)).toEqual({ lines: ['recent', 'recent'], incomplete: true })
})

test('tells the lines that are settled from those that need older history', () => {
  const recent: Revision = {
    commitId: 'recent',
    blobId: 'v9',
    parents: [{ blobId: 'v8', unchanged: [{ parentLine: 1, line: 1, count: 2 }, { parentLine: 3, line: 4, count: 1 }] }],
  }
  expect(traceLines([recent], 5).map((origin) => origin.settled)).toEqual([false, false, true, false, true])
})

test('keeps line numbers straight when edits above shift a line many times', () => {
  // Every commit adds one line at the top, so line 1 is the newest and the last line is the oldest.
  const count = 300
  const revisions: Revision[] = Array.from({ length: count }, (_, index) => ({
    commitId: `c${index}`,
    blobId: `v${index}`,
    parents: [{ blobId: index === count - 1 ? null : `v${index + 1}`, unchanged: [{ parentLine: 1, line: 2, count: count - index - 1 }] }],
  }))
  expect(computeBlame(revisions, count).lines).toEqual(revisions.map((revision) => revision.commitId))
})

test('follows a file through a move that also edited it', () => {
  const edited: Revision = { commitId: 'edited', blobId: 'n2', parents: [{ blobId: 'n1', unchanged: [{ parentLine: 1, line: 2, count: 3 }] }] }
  const moved: Revision = { commitId: 'moved', blobId: 'n1', parents: [{ blobId: null, unchanged: [] }] }
  const before = { revisions: [edited, moved], mayBeMoved: true }
  const origins = traceLines(joinHistory([before]), 4)
  expect(origins.map(({ commitId, settled }) => [commitId, settled])).toEqual([['edited', true], ['moved', false], ['moved', false], ['moved', false]])

  const movedFrom = { blobId: 'v1', unchanged: unchangedBlocks('a\nb\nc', 'a\nB\nc') }
  const history = joinHistory([before, { revisions: [created], movedFrom, mayBeMoved: false }])
  expect(computeBlame(history, 4)).toEqual({ lines: ['edited', 'created', 'moved', 'created'], incomplete: false })
})

test('a file that was not moved starts at its first commit', () => {
  const parts = [{ revisions: [created], mayBeMoved: true }, { revisions: [], mayBeMoved: false }]
  expect(computeBlame(joinHistory(parts), 2)).toEqual({ lines: ['created', 'created'], incomplete: false })
})

test('finds the unchanged lines of two texts, whatever their line endings', () => {
  expect(unchangedBlocks('a\r\nb\r\nc\r\nd', 'x\na\nc\nd')).toEqual([
    { parentLine: 1, line: 2, count: 1 },
    { parentLine: 3, line: 3, count: 2 },
  ])
})
