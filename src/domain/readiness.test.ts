import { expect, test } from 'vitest'
import type { PullRequest, RequiredChecks, Votes } from './model'
import { readiness } from './readiness'

const pr = (changes: Partial<Omit<PullRequest, 'votes'>> & { votes?: Partial<Votes> } = {}) =>
  ({ isDraft: false, hasConflicts: false, ...changes, votes: { approved: 0, waiting: 0, rejected: 0, ...changes.votes } }) as PullRequest
const checks = (passed: number, failed = 0, running = 0): RequiredChecks => ({ passed, failed, running })
const texts = (...args: Parameters<typeof readiness>) => readiness(...args).map(({ text }) => text)

test('a PR ready to merge says so', () => {
  expect(readiness(pr({ votes: { approved: 2 } }), checks(3))).toEqual([
    { text: '2 approvals', tone: 'good' },
    { text: 'Required checks passed', tone: 'good' },
  ])
})

test('the worst vote wins', () => {
  expect(texts(pr({ votes: { approved: 1, waiting: 1 } }), undefined)).toEqual(['Waiting for author'])
  expect(texts(pr({ votes: { approved: 1, waiting: 1, rejected: 1 } }), undefined)).toEqual(['Rejected'])
  expect(texts(pr(), undefined)).toEqual(['No approvals yet'])
})

test('failed checks come before running ones, and a PR with no required checks says nothing of them', () => {
  expect(texts(pr(), checks(1, 2, 1))).toEqual(['No approvals yet', '2 of 4 required checks failed'])
  expect(texts(pr(), checks(1, 0, 1))).toEqual(['No approvals yet', '1 required check running'])
  expect(texts(pr(), checks(0))).toEqual(['No approvals yet'])
})

test('a draft and conflicts come first', () => {
  expect(texts(pr({ isDraft: true, hasConflicts: true, votes: { approved: 1 } }), checks(1))).toEqual([
    'Draft',
    'Merge conflicts',
    '1 approval',
    'Required checks passed',
  ])
})
