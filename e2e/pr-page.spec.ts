import type { BrowserContext, Page } from '@playwright/test'
import { expect, LIVE, mockJson, rawThread, saveSettings, signInAs, test, type Captured } from './harness'

const PR = `${LIVE.repo}/pullrequest/${LIVE.prId}`
const THREADS = /pullRequests\/6\/threads\?/
const filterOf = (page: Page) => page.locator('.repos-activity-filter-dropdown button')
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText())

/** Answers writes to the PR. Reads still go to the live service. */
async function mockPrWrites(context: BrowserContext, answer: { status: number; json: unknown }): Promise<Captured[]> {
  const writes: Captured[] = []
  await context.route(/pullRequests\/6\?/, async (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fallback()
    writes.push({ method: request.method(), url: request.url(), body: request.postDataJSON() as unknown })
    await route.fulfill(answer)
  })
  return writes
}

const changeButton = (page: Page) => page.getByRole('button', { name: 'Change target branch' })
const search = (page: Page) => page.getByRole('combobox', { name: 'Find a branch' })

test('the header copies the target branch, and changes it after one confirmation', async ({ context, page }) => {
  await signInAs(context, LIVE.authorId)
  await mockJson(context, THREADS, { value: [] })
  const writes = await mockPrWrites(context, { status: 200, json: {} })
  await page.goto(PR)

  await page.getByRole('button', { name: 'Copy target branch' }).click()
  await expect(page.getByText('Copied to clipboard!')).toBeVisible()
  expect(await clipboard(page)).toBe('main')

  await changeButton(page).click()
  await expect(page.getByRole('option', { name: /^main/ })).toContainText('current')
  await expect(page.getByRole('option', { name: 'workitem-5-create-beautiful-webpage' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(search(page)).toHaveCount(0)
  await expect(changeButton(page)).toBeFocused()

  await page.keyboard.press('Enter')
  await page.keyboard.type('workitem-9')
  await expect(page.getByRole('option')).toHaveCount(2)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  const confirm = page.getByRole('dialog', { name: 'Change target branch' })
  await expect(confirm).toContainText('Change the target branch of !6?')
  await expect(confirm).toContainText('main')
  await expect(confirm).toContainText('workitem-9-python-subtraction-script')
  expect(writes).toEqual([])

  const reloaded = page.waitForEvent('load')
  await page.getByRole('button', { name: 'Change target', exact: true }).click()
  await reloaded
  expect(writes).toEqual([
    {
      method: 'PATCH',
      url: expect.stringContaining('/_apis/git/repositories/repo-demo-02/pullRequests/6?api-version=7.1'),
      body: { targetRefName: 'refs/heads/workitem-9-python-subtraction-script' },
    },
  ])
})

test('the change popover shows why Azure DevOps refused', async ({ context, page }) => {
  await signInAs(context, LIVE.authorId)
  const message = 'TF401179: An active pull request for the source and target branch already exists.'
  const writes = await mockPrWrites(context, { status: 409, json: { message } })
  await page.goto(PR)
  await changeButton(page).click()
  await page.getByRole('option', { name: 'workitem-4-test' }).click()
  await page.getByRole('button', { name: 'Change target', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText(message)
  expect(writes).toHaveLength(1)
})

test('signed out: opens on the active comments, copies one comment, and offers no change of target', async ({ page }) => {
  await page.goto(PR)
  await expect(filterOf(page)).toHaveText('Active comments (18)')
  await expect(page.locator('#__bolt-active_comments')).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveClass(/azx-filtering/)
  expect(await page.locator('.repos-pr-details-page').evaluate((element) => element.scrollTop)).toBe(0)
  await expect(page.getByRole('button', { name: 'Copy target branch' })).toBeVisible()
  await expect(changeButton(page)).toHaveCount(0)

  // Thread 22 is the second newest. Its native link names the id that the prompt must carry.
  const thread = page.locator('.activity-feed-list .repos-discussion-thread').nth(1)
  await thread.scrollIntoViewIfNeeded()
  await thread.getByRole('button', { name: 'Copy link' }).click()
  await expect.poll(() => clipboard(page)).toContain('discussionId=')
  const id = /discussionId=(\d+)/.exec(await clipboard(page))![1]
  expect(id).toBe('22')
  await thread.getByRole('button', { name: 'Copy prompt' }).click()
  await expect(page.getByText('Prompt copied!')).toBeVisible()
  const prompt = await clipboard(page)
  expect(prompt).toContain('Resolve this review comment.')
  expect(prompt).toContain(`Author: copilot\nLink: ${PR}?discussionId=22\n\n👀 Got it!`)

  // A replied thread has one button, and it names the thread, not the reply.
  const replied = page.locator('.activity-feed-list .repos-discussion-thread').last()
  await replied.scrollIntoViewIfNeeded()
  await replied.getByRole('button', { name: 'Copy prompt' }).click()
  await expect.poll(() => clipboard(page)).toContain('discussionId=6\n')
  expect((await clipboard(page)).match(/Reply from System Administrator:/g)).toHaveLength(2)

  // The user's own choice of filter stays, also after another tab.
  await filterOf(page).scrollIntoViewIfNeeded()
  await page.waitForTimeout(500)
  await filterOf(page).click()
  await page.locator('#__bolt-all_comments').click()
  await expect(filterOf(page)).toHaveText('All comments (18)')
  await page.locator('#__bolt-tab-commits').click()
  await expect(filterOf(page)).toHaveCount(0)
  await page.locator('#__bolt-tab-overview').click()
  await page.waitForTimeout(1500)
  await expect(filterOf(page)).toHaveText('All comments (18)')
})

test('a link to one comment keeps the filter that shows it', async ({ page }) => {
  await page.goto(`${PR}?discussionId=10`)
  await expect(page.getByRole('button', { name: 'Copy prompt' }).nth(1)).toBeVisible()
  await page.waitForTimeout(1500)
  await expect(filterOf(page)).toHaveText(/^Show everything/)
})

test('a summary that auto-close is about to close does not count as an open comment', async ({ context, page }) => {
  await signInAs(context, LIVE.authorId)
  const summary = rawThread('Cursor', 'Cursor Bugbot has reviewed your changes and found no issues.')
  await mockJson(context, /pullRequests\/6\/threads/, { value: [summary] })
  await page.goto(PR)
  await expect(page.getByText('Closed 1 Cursor summary on !6')).toBeVisible()
  await page.waitForTimeout(1000)
  await expect(filterOf(page)).toHaveText(/^Show everything/)
})

const POLICIES = /policy\/evaluations/
const policy = (status: string, buildId: number, displayName: string) => ({
  status,
  configuration: { isEnabled: true, type: { displayName: 'Build' }, settings: { displayName } },
  context: { buildId, buildDefinitionName: 'ci' },
})

test('the prompt menu copies the failing builds and the open comments', async ({ context, page }) => {
  await signInAs(context, 'me', 'Me')
  await mockJson(context, THREADS, {
    value: [
      rawThread('Cursor', '### Row is lost\n\n<!-- id -->\n\n[Fix in Cursor](https://cursor.com/open)', {
        id: 71,
        threadContext: { filePath: '/index.html', rightFileStart: { line: 12 } },
      }),
      rawThread('Cursor', 'Cursor Bugbot has reviewed your changes and found 1 potential issue.', { id: 72 }),
      rawThread('me', 'Wait for the core PR', { id: 73 }),
      rawThread('Ana', 'Old', { id: 74, status: 'fixed' }),
    ],
  })
  const evaluations = await mockJson(context, POLICIES, {
    value: [policy('rejected', 501, 'CI'), policy('rejected', 502, 'Deploy check'), policy('approved', 503, 'Lint')],
  })
  await mockJson(context, /builds\/501\/timeline/, {
    records: [
      { type: 'Job', name: 'Build', result: 'failed' },
      { type: 'Task', name: 'Test', result: 'failed', log: { id: 9 }, issues: [{ type: 'error', message: '2 tests failed' }, { type: 'warning', message: 'slow' }] },
      { type: 'Task', name: 'Pack', result: 'failed', log: { id: 10 }, issues: [] },
    ],
  })
  await context.route(/builds\/501\/logs\/10\?/, (route) =>
    route.fulfill({ contentType: 'text/plain', body: '2026-12-14T15:53:42.9640755Z \u001b[31mpack broke\u001b[0m\r\n' }),
  )
  await context.route(/builds\/502\/timeline/, (route) => route.fulfill({ status: 204 }))
  await mockJson(context, /builds\/502\?/, { validationResults: [{ result: 'error', message: 'The pipeline is not valid.' }] })
  await page.goto(PR)

  const open = page.getByRole('button', { name: 'Copy prompt' }).first()
  await expect(open).toBeVisible()
  expect(evaluations).toHaveLength(0)
  await open.click()
  await page.getByRole('menuitem', { name: 'Resolve the active comments' }).click()
  await expect(page.getByText('Prompt copied!')).toBeVisible()
  const comments = await clipboard(page)
  expect(comments).toContain(`### Comment 1\nFile: /index.html, line 12\nAuthor: Cursor\nLink: ${PR}?discussionId=71\n\n### Row is lost\n\nJudge each`)
  expect(comments).not.toContain('Comment 2')

  await open.click()
  const failing = page.getByRole('menuitem', { name: 'Fix the failing build' })
  await expect(failing).toHaveAttribute('aria-disabled', 'false')
  await failing.click()
  await expect.poll(() => clipboard(page)).toContain('The build for this pull request is failing')
  const failures = await clipboard(page)
  expect(failures).toContain(`### CI\n${LIVE.repo.replace('/_git/repo-demo-02', '')}/_build/results?buildId=501\n\n\`\`\`\nTest:\n2 tests failed\nPack:\npack broke\n\`\`\``)
  expect(failures).toContain('### Deploy check')
  expect(failures).toContain('The pipeline is not valid.')
  expect(failures).not.toContain('Lint')
})

const CONFLICTS = /pullRequests\/6\/conflicts/

test('the prompt menu copies the files in conflict and what each branch did to them', async ({ context, page }) => {
  await signInAs(context, 'me', 'Me')
  const calls = await mockJson(context, CONFLICTS, {
    value: [
      { conflictId: 1, conflictType: 'editDelete', conflictPath: '/app.js' },
      { conflictId: 2, conflictType: 'rename1to2', conflictPath: '/src/old name.ts' },
      { conflictId: 3, conflictType: 'directoryChild', conflictPath: '/lib/a.ts' },
    ],
  })
  await page.goto(PR)
  const open = page.getByRole('button', { name: 'Copy prompt' }).first()
  await expect(open).toBeVisible()
  expect(calls).toHaveLength(0)
  await open.click()
  await page.getByRole('menuitem', { name: 'Resolve the merge conflicts' }).click()
  await expect(page.getByText('Prompt copied!')).toBeVisible()
  const source = 'workitem-5-create-beautiful-webpage'
  expect(await clipboard(page)).toContain(
    `${PR}\nBranch: ${source} into main\n\nConflicts:\n- /app.js: edited on ${source}, deleted on main\n- /src/old name.ts: renamed on ${source}, renamed on main\n- /lib/a.ts: in conflict between ${source} and main\n\nMerge the latest main into ${source}.`,
  )
})

test('the prompt menu says why an entry has nothing to do', async ({ context, page }) => {
  await signInAs(context, LIVE.authorId)
  await mockJson(context, THREADS, { value: [rawThread('Ana', 'Old', { status: 'fixed' })] })
  await mockJson(context, POLICIES, { value: [policy('approved', 503, 'Lint')] })
  await mockJson(context, CONFLICTS, { value: [] })
  await page.goto(PR)
  await page.getByRole('button', { name: 'Copy prompt' }).first().click()
  const failing = page.getByRole('menuitem', { name: 'Fix the failing build' })
  await expect(failing).toContainText('No failing build')
  await expect(failing).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByRole('menuitem', { name: 'Resolve the active comments' })).toContainText('No active comments')
  await expect(page.getByRole('menuitem', { name: 'Resolve the merge conflicts' })).toContainText('No conflicts')
  await expect(filterOf(page)).toHaveText(/^Show everything/)
})

interface StackedPr {
  id: number
  title: string
  source: string
  target: string
  commits: string[]
}

/** Answers the active PRs and their commit lists. `commits` is newest first, and its first entry is the branch head. */
async function mockStack(context: BrowserContext, prs: StackedPr[]) {
  await mockJson(context, /pullrequests\?searchCriteria/, {
    value: prs.map((pr) => ({
      pullRequestId: pr.id,
      title: pr.title,
      status: 'active',
      createdBy: { id: LIVE.authorId, displayName: 'copilot' },
      sourceRefName: `refs/heads/${pr.source}`,
      targetRefName: `refs/heads/${pr.target}`,
      lastMergeSourceCommit: { commitId: pr.commits[0] },
      lastMergeTargetCommit: { commitId: 'base' },
      repository: { id: 'repo', project: { id: 'project' } },
    })),
  })
  await mockJson(context, /\/commits\?/, ({ url }: Captured) => {
    const query = new URL(url).searchParams
    const pr = prs.find(({ commits }) => commits[0] === query.get('searchCriteria.compareVersion.version'))!
    const own = query.has('searchCriteria.historyMode') ? pr.commits.filter((commit) => commit.startsWith(pr.source)) : pr.commits
    return { value: own.map((commitId) => ({ commitId, comment: commitId, author: { name: 'x', date: '2026-12-11T10:00:00Z' } })) }
  })
}

test('the stack bar shows the merge order and how each PR is tied to this one, on every tab', async ({ context, page }) => {
  await mockStack(context, [
    { id: 5, title: 'Core service for webhooks', source: 'core', target: 'main', commits: ['core3', 'core2', 'core1'] },
    { id: 6, title: 'Copilot Generated PR for work item #5', source: 'mine', target: 'base', commits: ['mine2', 'mine1', 'core1'] },
    { id: 7, title: 'Base branch', source: 'base', target: 'main', commits: ['base1'] },
    { id: 8, title: 'Docs on top', source: 'docs', target: 'main', commits: ['docs1', 'mine2', 'mine1', 'core1'] },
    { id: 9, title: 'Not related', source: 'other', target: 'main', commits: ['other1'] },
  ])
  await page.goto(PR)
  const steps = page.getByRole('navigation', { name: 'Merge order' }).getByRole('listitem')
  const expected = [
    /1.*!5 Core service for webhooks.*its commits are in this PR.*2 commits behind/,
    /2.*!7 Base branch.*this PR targets its branch$/,
    /3.*!6 This PR$/,
    /4.*!8 Docs on top.*this PR's commits are in it$/,
  ]
  await expect(steps).toHaveText(expected)
  await expect(steps.nth(2)).toHaveAttribute('aria-current', 'step')
  await expect(steps.first().getByRole('link')).toHaveAttribute('href', `${LIVE.repo}/pullrequest/5`)
  await page.locator('#__bolt-tab-commits').click()
  await expect(page).toHaveURL(/_a=commits/)
  await expect(steps).toHaveText(expected)
})

test('a PR that stands alone has no stack bar', async ({ context, page }) => {
  await mockStack(context, [
    { id: 6, title: 'Mine', source: 'mine', target: 'main', commits: ['mine1'] },
    { id: 9, title: 'Not related', source: 'other', target: 'main', commits: ['other1'] },
  ])
  await page.goto(PR)
  await expect(page.getByRole('button', { name: 'Copy target branch' })).toBeVisible()
  await page.waitForTimeout(1500)
  await expect(page.getByRole('navigation', { name: 'Merge order' })).toHaveCount(0)
})

test('works after a click in the PR list, and offers each comment prompt when there are several', async ({ context, page }) => {
  const preset = (id: string, label: string) => ({ id, label, kind: 'one-comment' as const, template: `${label}: {{sourceBranch}}\n{{comment}}` })
  await saveSettings(context, { prompts: [preset('a', 'Fix it'), preset('b', 'Explain it')] })
  await page.goto(`${LIVE.repo}/pullrequests?_a=active`)
  let loads = 0
  page.on('load', () => loads++)
  await page.locator('a[href*="/pullrequest/6"]').first().click()
  await expect(filterOf(page)).toHaveText('Active comments (18)')
  expect(loads).toBe(0)

  const thread = page.locator('.activity-feed-list .repos-discussion-thread').first()
  await thread.scrollIntoViewIfNeeded()
  await thread.getByRole('button', { name: 'Copy prompt' }).click()
  await expect(page.getByRole('menuitem', { name: 'Fix it' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Prompt copied!')).toBeVisible()
  expect(await clipboard(page)).toContain('Explain it: workitem-5-create-beautiful-webpage\nAuthor: copilot')
  // No preset is about the whole pull request, so the header has no prompt menu.
  await expect(page.locator('.repos-pr-header').getByRole('button', { name: 'Copy prompt' })).toHaveCount(0)
})
