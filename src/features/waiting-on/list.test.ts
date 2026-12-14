import { expect, test } from 'vitest'
import type { PullRequest, Thread } from '@/domain/model'
import { findLinks, linkKey, linksOfAuthor, repoRefFrom, toLink, type PrLink } from './list'

const repoRef = { orgUrl: 'https://dev.azure.com/acme', project: 'Shop App', repo: 'web' }
const web = (prId: number): PrLink => ({ repoRef, prId })
const url = (prId: number) => `https://dev.azure.com/acme/Shop%20App/_git/web/pullrequest/${prId}`

test.each([
  ['a Markdown link', `See [web !42](${url(42)}).`],
  ['a raw space', 'https://dev.azure.com/acme/Shop App/_git/web/pullrequest/42'],
  ['another case', 'https://dev.azure.com/acme/Shop%20App/_git/web/pullRequest/42'],
  ['a query string', `${url(42)}?_a=files&path=/a.ts`],
  ['a hash', `${url(42)}#top`],
  ['the old host', 'https://acme.visualstudio.com/Shop%20App/_git/web/pullrequest/42'],
  ['the old host with its collection', 'https://acme.visualstudio.com/DefaultCollection/Shop%20App/_git/web/pullrequest/42'],
  ['the end of a sentence', `after ${url(42)}.`],
])('finds a link with %s', (_, text) => {
  expect(findLinks(text)).toEqual([web(42)])
})

test('finds each pull request once, in order', () => {
  const text = `1. ${url(7)}\n2. [files](${url(42)}?_a=files), https://ACME.visualstudio.com/Shop App/_git/web/pullrequest/7\n3. https://dev.azure.com/oocx/_git/test/pullrequest/7`
  expect(findLinks(text)).toEqual([web(7), web(42), { repoRef: { orgUrl: 'https://dev.azure.com/oocx', project: 'test', repo: 'test' }, prId: 7 }])
})

test.each([
  'https://dev.azure.com/acme/Shop/_git/web/pullrequests',
  'https://dev.azure.com/acme/Shop/_workitems/edit/42',
  'https://example.com/acme/Shop/_git/web/pullrequest/42',
  'https://dev.azure.com/acme/100%/_git/web/pullrequest/42',
  'Shop/_git/web/pullrequest/42',
])('finds no pull request in %s', (text) => {
  expect(findLinks(text)).toEqual([])
})

test('a link that is not a pull request does not swallow the one after it', () => {
  expect(findLinks(`https://dev.azure.com/acme/Shop/_wiki and ${url(42)}`)).toEqual([web(42)])
})

test('the organization and the id decide if two links are the same', () => {
  expect(linkKey(web(42))).toBe(linkKey(toLink({ orgUrl: 'https://ACME.visualstudio.com', project: 'shop app', repo: 'Web' }, 42)))
  expect(linkKey(web(42))).not.toBe(linkKey(web(43)))
})

test('reads its own organization where the page is, and any other one on its own host', () => {
  expect(repoRefFrom('https://dev.azure.com/Acme', web(42)).orgUrl).toBe('https://dev.azure.com/Acme')
  expect(repoRefFrom('https://acme.visualstudio.com', web(42)).orgUrl).toBe('https://acme.visualstudio.com')
  expect(repoRefFrom('https://dev.azure.com/nekoiru', web(42))).toEqual({ ...repoRef, orgUrl: 'https://acme.visualstudio.com' })
})

let nextId = 1
const comment = (author: string, text: string) => ({ id: nextId++, author: { id: author, name: author, avatarUrl: null }, text, date: '' })
const thread = (...comments: Thread['comments']): Thread => ({ id: nextId++, status: 'closed', file: null, comments })

test('lists what the author links to in the description, the comments and the replies, once each and without the pull request itself', () => {
  const description = `Part of ${url(1)}. Needs ${url(70)} and ${url(42)}.`
  const pr = { id: 1, repoRef, description, author: { id: 'me' } } as PullRequest
  const threads = [
    thread(comment('ana', `Like ${url(60)}`), comment('me', `No, after ${url(71)}`)),
    thread(comment('me', `After ${url(72)}, and still ${url(42)}`), comment('ana', `And ${url(61)}`)),
  ]
  expect(linksOfAuthor(pr, threads)).toEqual([web(70), web(42), web(71), web(72)])
  expect(linksOfAuthor({ ...pr, description: '' }, [])).toEqual([])
})
