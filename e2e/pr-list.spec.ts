import type { BrowserContext, Locator, Page } from '@playwright/test'
import { expect, LIVE, mockJson, rawThread, signInAs, test } from './harness'

const LIST = `${LIVE.repo}/pullrequests?_a=active`
const ME = 'me-0001'

const row = (page: Page, prId: number) => page.locator(`.repos-pr-list [role=row][href$="/pullrequest/${prId}"]`)
const commentCell = (page: Page, prId: number) => row(page, prId).locator('[role=gridcell]', { has: page.locator('.repos-pr-list-comment-count') })
const authors = (page: Page, prId: number) => row(page, prId).getByRole('button', { name: /^Open comments/ })
const card = (page: Page, prId: number) => page.getByRole('dialog', { name: `Open comments on pull request ${prId}` })

async function expectInsideViewport(page: Page, locator: Locator) {
  const box = (await locator.boundingBox())!
  const viewport = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
}

const expectToFit = (inner: Locator, outer: Locator) =>
  expect(async () => {
    const [a, b] = [(await inner.boundingBox())!, (await outer.boundingBox())!]
    expect(a.x + a.width).toBeLessThanOrEqual(b.x + b.width)
  }).toPass({ timeout: 5000 })

const FINDING = `### Response adjusted still uses \`Sp\` flag

**Medium Severity**

<!-- DESCRIPTION START -->
The adjusted value reads the old flag, so a group member without access still sees it. ${'It also affects the export. '.repeat(12)}
<!-- DESCRIPTION END -->`

const THREADS: Record<number, unknown[]> = {
  21: [
    rawThread('Ana Ruiz', 'Can we **reuse** the [existing helper](https://example.com) here?', {
      id: 501,
      threadContext: { filePath: '/src/access/AccessPolicy.cs', rightFileStart: { line: 58 } },
    }),
    rawThread('Ana Ruiz', 'Missing a test for the empty case', { id: 502 }),
    rawThread('Ana Ruiz', 'Already handled', { id: 503, status: 'fixed' }),
    rawThread('Cursor', FINDING, { id: 504, threadContext: { filePath: '/src/Response.tsx', rightFileStart: { line: 12 } } }),
    rawThread(ME, 'wait for the core PR', { id: 505 }),
  ],
  19: [rawThread(ME, 'ask about the migration', { id: 506 })],
  18: [rawThread('Ana Ruiz', 'Done, thanks', { id: 507, status: 'closed' })],
  7: ['Ana Ruiz', 'Bo Lind', 'Cursor', ME].map((name) => rawThread(name, 'One thing to fix')),
}

const mockThreads = (context: BrowserContext) =>
  mockJson(context, /pullRequests\/\d+\/threads/, ({ url }: { url: string }) => ({
    value: THREADS[Number(/pullRequests\/(\d+)/.exec(url)![1])] ?? [],
  }))

/** 21 is built on 20, and 20 on 19, which got one more commit after 20 merged it. */
const STACK: Record<number, { all: string[]; firstParent: string[]; title: string }> = {
  21: { title: 'Show access on the group page', all: ['e2', 'e1', 'd2', 'd1', 'c2', 'c1'], firstParent: ['e2', 'e1'] },
  20: { title: 'Move access checks to the group', all: ['d2', 'd1', 'c2', 'c1'], firstParent: ['d2', 'd1'] },
  19: { title: 'Core access model', all: ['c3', 'c2', 'c1'], firstParent: ['c3', 'c2', 'c1'] },
}

async function mockStack(context: BrowserContext) {
  const person = { id: ME, displayName: 'Me' }
  await mockJson(context, /\/pullrequests\?searchCriteria\.status=active/, {
    value: Object.entries(STACK).map(([id, { title, all }]) => ({
      pullRequestId: Number(id),
      title,
      status: 'active',
      createdBy: person,
      sourceRefName: `refs/heads/pr-${id}`,
      targetRefName: 'refs/heads/main',
      lastMergeSourceCommit: { commitId: all[0] },
      lastMergeTargetCommit: { commitId: 'main' },
      repository: { id: 'repo', project: { id: 'project' } },
    })),
  })
  await mockJson(context, /\/commits\?searchCriteria/, ({ url }: { url: string }) => {
    const query = new URL(url).searchParams
    const pr = Object.values(STACK).find(({ all }) => all[0] === query.get('searchCriteria.compareVersion.version'))!
    const commits = query.get('searchCriteria.historyMode') === 'firstParent' ? pr.firstParent : pr.all
    return { value: commits.map((commitId) => ({ commitId, comment: commitId, author: { name: 'Me', date: '2026-12-11T10:00:00Z' } })) }
  })
}

test.describe('signed in', () => {
  let threadCalls: unknown[]
  test.beforeEach(async ({ context, page }) => {
    await signInAs(context, ME)
    threadCalls = await mockThreads(context)
    await mockStack(context)
    await page.goto(LIST)
    await expect(authors(page, 21)).toBeVisible()
  })

  test('a row shows whose open comments it has, and my own as notes', async ({ page }) => {
    await expect(authors(page, 21)).toHaveAccessibleName('Open comments: Ana Ruiz 2, Cursor 1, Your notes 1')
    await expect(authors(page, 21)).toHaveText('AR2C11')
    await expect(authors(page, 19)).toHaveAccessibleName('Open comments: Your notes 1')
    await expect(authors(page, 19)).toHaveText('1')
    await expect(authors(page, 7)).toHaveText(/\+2$/)
    await expect(authors(page, 18)).toHaveCount(0)
    await expect(authors(page, 20)).toHaveCount(0)
    // At 1280 Azure DevOps drops the reviewers column.
    for (const width of [1500, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(row(page, 21).locator('[role=gridcell]')).toHaveCount(width === 1500 ? 5 : 4)
      for (const prId of [21, 7]) await expectToFit(authors(page, prId), commentCell(page, prId))
    }
  })

  test('the card lists the open threads and stays open while the pointer moves into it', async ({ page }) => {
    const popover = card(page, 21)
    await commentCell(page, 21).hover({ position: { x: 20, y: 20 } })
    await expect(popover).toBeVisible()
    await expect(popover.getByRole('heading')).toHaveText([/Ana Ruiz\s*2/, /Cursor\s*1/, /Your notes\s*1/])
    await expect(popover.getByRole('link')).toHaveCount(4)
    const first = popover.getByRole('link').first()
    await expect(first).toContainText('Can we reuse the existing helper here?')
    await expect(first).toContainText('AccessPolicy.cs:58')
    await expect(first).toContainText(/\d+(d|mo|y) ago/)
    await expect(first).toHaveAttribute('href', /\/pullrequest\/21\?discussionId=501$/)
    const finding = popover.getByRole('link', { name: 'Response adjusted' })
    await expect(finding).toContainText('Response adjusted still uses Sp flag · Medium Severity · The adjusted value')
    await expect(popover).not.toContainText('DESCRIPTION')
    expect((await finding.boundingBox())!.height).toBeLessThan(80)
    await expectInsideViewport(page, popover)

    await popover.evaluate((element) => {
      const seen = window as unknown as { cardFlickered?: boolean }
      element.addEventListener('beforetoggle', () => (seen.cardFlickered = true))
    })
    const target = (await popover.getByRole('link').nth(2).boundingBox())!
    await page.mouse.move(target.x + 60, target.y + 10, { steps: 25 })
    await page.waitForTimeout(600)
    await expect(popover).toBeVisible()
    expect(await page.evaluate(() => 'cardFlickered' in window)).toBe(false)

    await page.keyboard.press('Escape')
    await expect(popover).toBeHidden()
    await page.waitForTimeout(400)
    await expect(popover).toBeHidden()

    await commentCell(page, 21).hover()
    await expect(popover).toBeVisible()
    await page.mouse.move(400, 20)
    await expect(popover).toBeHidden()
  })

  test('the card works from the keyboard', async ({ page }) => {
    const trigger = authors(page, 21)
    await row(page, 21).locator('.bolt-coin').last().focus()
    await page.keyboard.press('Tab')
    await expect(trigger).toBeFocused()
    await expect(card(page, 21)).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(card(page, 21).getByRole('link').first()).toBeFocused()
    await page.waitForTimeout(400)
    await expect(card(page, 21)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(card(page, 21)).toBeHidden()
    await expect(trigger).toBeFocused()
    await page.waitForTimeout(400)
    await expect(card(page, 21)).toBeHidden()
    await page.keyboard.press('Enter')
    await expect(card(page, 21)).toBeVisible()
    expect(page.url()).toBe(LIST)
  })

  test('a stacked PR names the PR directly below it', async ({ page }) => {
    const pill = (prId: number) => row(page, prId).getByRole('link', { name: /^After/ })
    await expect(pill(21)).toHaveText(['after !20'])
    await expect(pill(20)).toHaveText(['after !19'])
    await expect(pill(19)).toHaveCount(0)
    await expect(pill(21)).toHaveAttribute('href', /\/pullrequest\/20$/)

    await pill(20).hover()
    await expect(page.getByRole('tooltip')).toHaveText('Builds on !19 Core access modelThis branch is 1 commit behind it')
    await pill(21).hover()
    await expect(page.getByRole('tooltip')).toHaveText('Builds on !20 Move access checks to the group')

    await commentCell(page, 21).hover()
    await expect(card(page, 21)).toBeVisible()

    await pill(20).click()
    await expect(page).toHaveURL(/\/pullrequest\/19$/)
  })

  test('page changes do not fetch again, and a reused row follows its new PR', async ({ page }) => {
    const rows = await page.locator('.repos-pr-list [role=row]').count()
    await expect.poll(() => threadCalls.length).toBe(rows)
    await row(page, 18).evaluate((element) => {
      for (let i = 0; i < 50; i++) element.append(document.createElement('i'))
    })
    await authors(page, 21).evaluate((element) => element.parentElement!.remove())
    await expect(authors(page, 21)).toBeVisible()
    await row(page, 18).evaluate((element) => element.setAttribute('href', element.getAttribute('href')!.replace(/18$/, '21')))
    await expect(authors(page, 21)).toHaveCount(2)
    expect(threadCalls.length).toBe(rows)
  })
})

test('real comments open next to a row at the bottom of the window, and a link lands on its thread', async ({ page }) => {
  await page.goto(LIST)
  await expect(authors(page, LIVE.prId)).toHaveAccessibleName(/System Administrator \d+/)
  await expect(authors(page, LIVE.prId)).toHaveAccessibleName(/copilot \d+/)
  await row(page, LIVE.prId).evaluate((element) => element.scrollIntoView({ block: 'end' }))
  await commentCell(page, LIVE.prId).hover()
  const popover = card(page, LIVE.prId)
  await expect(popover).toBeVisible()
  await expect(popover.getByRole('link')).toHaveCount(18)
  await expectInsideViewport(page, popover)

  const link = popover.locator('a[href$="discussionId=9"]')
  await link.click()
  await expect(page).toHaveURL(/pullrequest\/6\?discussionId=9$/)
  const visibleThreads = page.locator('.repos-discussion-thread').filter({ hasText: '增加readme' })
  await expect(visibleThreads.first()).toBeInViewport()
  const links = await visibleThreads.getByRole('button', { name: 'Copy link' }).all()
  const copied: string[] = []
  for (const button of links) {
    const inView = await button.evaluate((element) => {
      const { top, bottom } = element.getBoundingClientRect()
      return top >= 0 && bottom <= innerHeight
    })
    if (!inView) continue
    await button.click()
    copied.push(await page.evaluate(() => navigator.clipboard.readText()))
  }
  expect(copied.some((url) => url.includes('discussionId=9#'))).toBe(true)
})
