import { expect, test } from 'vitest'
import type { PullRequest, Thread } from '@/domain/model'
import { addLink, crossOutLink, findLinks, linkKey, parseInput, readList, removeLink, repoRefFrom, toLink, type PrLink } from './list'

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

test('reads what the user typed', () => {
  expect(parseInput(' !42 ', repoRef)).toEqual(web(42))
  expect(parseInput('42', { ...repoRef, orgUrl: 'https://acme.visualstudio.com' })).toEqual(web(42))
  expect(parseInput(`${url(42)}?_a=files`, { ...repoRef, repo: 'other' })).toEqual(web(42))
  for (const text of ['', '!', 'web 42', 'https://example.com/42']) expect(parseInput(text, repoRef)).toBeNull()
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

const ONE = `**Waiting on**

- [web !42](${url(42)})

<!-- azx:waiting-on -->`

const TWO = `**Waiting on**

- [web !42](${url(42)})
- [web !43](${url(43)})

<!-- azx:waiting-on -->`

const NONE = `**Waiting on**

Nothing right now.

<!-- azx:waiting-on -->`

test('adds and removes one line', () => {
  expect(addLink(null, web(42))).toBe(ONE)
  expect(addLink(ONE, web(43))).toBe(TWO)
  expect(removeLink(TWO, web(43))).toBe(ONE)
  expect(removeLink(ONE, web(42))).toBe(NONE)
  expect(addLink(NONE, web(42))).toBe(ONE)
})

test('returns the same text when there is nothing to do', () => {
  expect(addLink(TWO, toLink({ ...repoRef, orgUrl: 'https://acme.visualstudio.com' }, 43))).toBe(TWO)
  expect(removeLink(ONE, web(43))).toBe(ONE)
  expect(removeLink(NONE, web(42))).toBe(NONE)
})

test('keeps the notes that somebody typed', () => {
  const noted = `**Waiting on** before Friday

* [web !42](${url(42)}) needs the new table, see ${url(50)}
  and a release
* [web !43](${url(43)})

Ask ${url(51)} first.

<!-- azx:waiting-on -->`
  expect(removeLink(noted, web(43))).toBe(noted.replace(`* [web !43](${url(43)})\n`, ''))
  expect(removeLink(noted, web(51))).toBe(noted)
  expect(addLink(removeLink(noted, web(43)), web(44))).toBe(noted.replace(`* [web !43](${url(43)})`, `- [web !44](${url(44)})`))
  const onlyNote = 'Ask first.\n<!-- azx:waiting-on -->'
  expect(addLink(onlyNote, web(42))).toBe(`Ask first.\n\n- [web !42](${url(42)})\n\n<!-- azx:waiting-on -->`)
})

const CROSSED = `**Waiting on**

- ~~[web !42](${url(42)})~~

<!-- azx:waiting-on -->`

test('crosses out one line, and adds it back', () => {
  expect(crossOutLink(null, web(42))).toBe(CROSSED)
  expect(crossOutLink(ONE, web(42))).toBe(CROSSED)
  expect(crossOutLink(NONE, web(42))).toBe(CROSSED)
  expect(crossOutLink(CROSSED, web(42))).toBe(CROSSED)
  expect(crossOutLink(ONE, web(43))).toBe(TWO.replace(`[web !43](${url(43)})`, '~~$&~~'))
  expect(addLink(CROSSED, web(42))).toBe(ONE)
  const noted = ONE.replace(/\)$/m, ') needs a release')
  expect(addLink(crossOutLink(noted, web(42)), web(42))).toBe(noted)
})

let nextId = 1
const comment = (author: string, text: string) => ({ id: nextId++, author: { id: author, name: author, avatarUrl: null }, text, date: '' })
const thread = (...comments: Thread['comments']): Thread => ({ id: nextId++, status: 'closed', file: null, comments })

const pr = (description = '') => ({ id: 1, repoRef, description, author: { id: 'me' } }) as PullRequest

test("joins everybody's lists, and knows which entries the viewer can remove", () => {
  const threads = [
    thread(comment('ana', TWO)),
    thread(comment('me', ONE)),
    thread(comment('ana', `Blocked by ${url(60)}`)),
    thread(comment('me', 'Ready?'), comment('ana', addLink(null, web(61)))),
  ]
  const read = (meId: string | null) => readList(pr(), threads, meId).map(({ link, removable }) => [link.prId, removable])
  expect(read('me')).toEqual([[42, true], [43, false]])
  expect(read(null)).toEqual([[42, false], [43, false]])
})

test('a link in a note is not an entry', () => {
  const text = `- [web !42](${url(42)}) after ${url(50)}\n\nSee ${url(51)}\n<!-- azx:waiting-on -->`
  expect(readList(pr(), [thread(comment('me', text))], 'me')).toEqual([{ link: web(42), linked: false, removable: true }])
})

test('takes the links of the author from the description and the comments', () => {
  const description = `Part of ${url(1)}. Needs ${url(70)} and ${url(42)}.`
  const threads = [thread(comment('ana', `Like ${url(60)}`), comment('me', `No, after ${url(71)}`)), thread(comment('ana', ONE))]
  expect(readList(pr(description), threads, 'me')).toEqual([
    { link: web(42), linked: true, removable: false },
    { link: web(70), linked: true, removable: true },
    { link: web(71), linked: true, removable: true },
  ])
})

test('a linked pull request stays out of the list once it is crossed out, until somebody adds it', () => {
  const ids = (...texts: string[]) => readList(pr(url(42)), texts.map((text) => thread(comment('me', text))), 'me').map(({ link }) => link.prId)
  expect(ids()).toEqual([42])
  expect(ids(CROSSED)).toEqual([])
  expect(ids(addLink(CROSSED, web(43)))).toEqual([43])
  expect(ids(CROSSED, ONE)).toEqual([42])
})
