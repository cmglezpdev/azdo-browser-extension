import { expect, test } from 'vitest'
import { parseRoute } from './route'

const repoRef = { orgUrl: 'https://dev.azure.com/acme', project: 'Shop App', repo: 'web' }

test('reads the repo, PR, tab and file from a PR URL', () => {
  expect(parseRoute('https://dev.azure.com/acme/Shop%20App/_git/web/pullrequest/42?_a=files&path=/src/a.cs')).toEqual({
    kind: 'pr',
    repoRef,
    prId: 42,
    tab: 'files',
    filePath: '/src/a.cs',
    threadId: null,
  })
})

test('reads the comment that a link names', () => {
  expect(parseRoute('https://dev.azure.com/acme/Shop%20App/_git/web/pullrequest/42?discussionId=7')).toMatchObject({ tab: 'overview', threadId: 7 })
})

test('opens on the overview tab when the URL names none', () => {
  expect(parseRoute('https://dev.azure.com/acme/Shop%20App/_git/web/pullrequest/42')).toMatchObject({ tab: 'overview', filePath: null })
})

test('reads the PR list and its tab', () => {
  const list = 'https://dev.azure.com/acme/Shop%20App/_git/web/pullrequests'
  expect(parseRoute(`${list}?_a=completed`)).toEqual({ kind: 'pr-list', repoRef, tab: 'completed' })
  expect(parseRoute(list)).toEqual({ kind: 'pr-list', repoRef, tab: null })
})

test('uses the repo name as the project when the URL leaves the project out', () => {
  expect(parseRoute('https://dev.azure.com/acme/_git/web/pullrequests')).toMatchObject({ repoRef: { project: 'web', repo: 'web' } })
})

test('supports visualstudio.com hosts', () => {
  expect(parseRoute('https://acme.visualstudio.com/DefaultCollection/Shop/_git/web/pullrequest/7')).toMatchObject({
    prId: 7,
    repoRef: { orgUrl: 'https://acme.visualstudio.com', project: 'Shop' },
  })
})

test('ignores pages that are not pull requests', () => {
  expect(parseRoute('https://dev.azure.com/acme/Shop/_workitems/assignedtome/').kind).toBe('other')
  expect(parseRoute('https://dev.azure.com/acme/Shop/_git/web?path=/README.md').kind).toBe('other')
})
