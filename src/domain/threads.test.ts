import { expect, test } from 'vitest'
import type { Person, Thread } from './model'
import { groupByAuthor, isReviewBotSummary } from './threads'

const person = (name: string): Person => ({ id: name, name, avatarUrl: null })
const thread = (author: string, text: string, over: Partial<Thread> = {}): Thread => ({
  id: 1,
  status: 'active',
  file: null,
  comments: [{ id: 1, author: person(author), text, date: '2026-12-11T10:00:00Z' }],
  ...over,
})
const BOTS = ['Cursor']
const REVIEWED = 'Cursor Bugbot has reviewed your changes using high effort and found 1 potential issue.'

test('recognizes the "has reviewed your changes" comment and the PR summary', () => {
  expect(isReviewBotSummary(thread('Cursor', REVIEWED), BOTS)).toBe(true)
  expect(isReviewBotSummary(thread('Cursor', '### PR Summary\n\nMoves access checks to the group.'), BOTS)).toBe(true)
})

test('never matches a finding', () => {
  const finding = '### Response adjusted still uses Sp flag\n\n**Medium Severity**\n\nReviewed by Cursor Bugbot'
  expect(isReviewBotSummary(thread('Cursor', finding, { file: { path: '/a.tsx', line: 58 } }), BOTS)).toBe(false)
  expect(isReviewBotSummary(thread('Cursor', finding), BOTS)).toBe(false)
  expect(isReviewBotSummary(thread('Cursor', `${REVIEWED}\n\n**High Severity**`), BOTS)).toBe(false)
})

test('leaves people, replied threads and closed threads alone', () => {
  expect(isReviewBotSummary(thread('Ana', REVIEWED), BOTS)).toBe(false)
  expect(isReviewBotSummary(thread('Cursor', REVIEWED, { status: 'closed' }), BOTS)).toBe(false)
  const replied = thread('Cursor', REVIEWED)
  const reply = { id: 2, author: person('Ana'), text: 'Looking', date: '' }
  expect(isReviewBotSummary({ ...replied, comments: [...replied.comments, reply] as unknown as Thread['comments'] }, BOTS)).toBe(false)
})

test('groups threads by who started them: people, then bots, then my own notes', () => {
  const groups = groupByAuthor([thread('Me', 'wait for core PR'), thread('Cursor', 'x'), thread('Ana', 'y'), thread('Cursor', 'z')], 'Me', BOTS)
  expect(groups.map((group) => [group.person.name, group.kind, group.threads.length])).toEqual([
    ['Ana', 'person', 1],
    ['Cursor', 'bot', 2],
    ['Me', 'me', 1],
  ])
})
