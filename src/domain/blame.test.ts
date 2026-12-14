import { expect, test } from 'vitest'
import { computeBlame, traceLines, type Revision } from './blame'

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
