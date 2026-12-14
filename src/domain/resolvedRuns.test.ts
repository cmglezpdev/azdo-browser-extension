import { expect, test } from 'vitest'
import { resolvedRuns, type FeedRow } from './resolvedRuns'

/** `R` is a resolved thread, `A` an active one, and `-` a row that is no thread. The ids count from 0. */
const feed = (rows: string): FeedRow[] =>
  [...rows].map((kind, index) => ({ threadId: kind === '-' ? null : index, resolved: kind === 'R' }))
const runs = (rows: string) => resolvedRuns(feed(rows)).map((run) => run.map((row) => row.threadId))

test('neighbours are together, and an active thread or a push splits them', () => {
  expect(runs('-RRARRR-R-')).toEqual([[1, 2], [4, 5, 6], [8]])
  expect(runs('RRA')).toEqual([[0, 1]])
})

test('a feed without resolved threads has no runs', () => {
  expect(runs('-A-A')).toEqual([])
  expect(runs('')).toEqual([])
})

test('when the feed has only resolved threads, none are together', () => {
  expect(runs('RRR')).toEqual([[0], [1], [2]])
  expect(runs('-RR')).toEqual([[1], [2]])
  expect(runs('-RR-')).toEqual([[1, 2]])
})
