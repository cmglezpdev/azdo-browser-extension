import type { Locator, Page } from '@playwright/test'
import { expect, LIVE, mockFeed, rawThread, saveSettings, test } from './harness'

const PR = `${LIVE.repo}/pullrequest/${LIVE.prId}`
const filterOf = (page: Page) => page.locator('.repos-activity-filter-dropdown button')
const native = (page: Page) => page.locator('.iteration-card-header:visible')
const line = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const bar = (page: Page, count: number) => page.getByRole('button', { name: new RegExp(`^${count} resolved comments`) })

const onFile = (filePath: string, line: number, text: string, over = {}) =>
  rawThread('Cursor', text, {
    status: 'fixed',
    threadContext: { filePath, rightFileStart: { line, offset: 1 }, rightFileEnd: { line, offset: 5 } },
    ...over,
  })
const onPr = (text: string, over = {}) => rawThread('Ana', text, { status: 'fixed', ...over })

test.beforeEach(({ context }) => saveSettings(context, { openActiveComments: false }))

test('a resolved comment is one line until a click, and an active one stays in full', async ({ context, page }) => {
  await mockFeed(context, [
    onFile('/index.html', 12, 'The title is wrong'),
    onFile('/README.md', 5, 'Still open', { status: 'active' }),
    onPr('## Ship it\n\nLooks **good**', { status: 'closed' }),
  ])
  await page.goto(PR)
  const title = line(page, 'index.html /index.html:12')
  await expect(title).toHaveAttribute('aria-expanded', 'false')
  await expect(title).toHaveText(/index\.html.*\/index\.html:12/)
  await line(page, 'Ana Ship it · Looks good').scrollIntoViewIfNeeded()
  await expect(page.getByText('Still open')).toBeVisible()
  await expect(page.getByText('The title is wrong')).toBeHidden()
  await expect(filterOf(page)).toHaveText(/^Show everything \(\d+\)/)

  await title.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('The title is wrong')).toBeVisible()
  await expect(page.getByRole('link', { name: 'index.html', exact: true })).toBeVisible()
  await expect(title).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByText('The title is wrong')).toBeHidden()
  await expect(title).toBeFocused()
})

test('neighbours share one bar that opens into lines, and a pending comment splits them', async ({ context, page }) => {
  await mockFeed(context, [
    onFile('/index.html', 12, 'First finding'),
    onFile('/src/app.ts', 3, 'Second finding', { status: 'wontFix' }),
    onFile('/index.html', 60, 'Third finding', { status: 'byDesign' }),
    onPr('Still open', { status: 'pending' }),
    onPr('Alone'),
  ])
  await page.goto(PR)
  await expect(bar(page, 3)).toHaveText('3 resolved comments index.html, app.ts')
  await expect(page.getByRole('button', { name: /resolved comments/ })).toHaveCount(1)
  // The page fills a comment in only when it is near the window.
  await line(page, 'Ana Alone').scrollIntoViewIfNeeded()
  await expect(page.getByText('Still open')).toBeVisible()
  const lines = page.getByRole('button', { name: /^(index\.html|app\.ts) / })
  await expect(lines).toHaveCount(0)

  await bar(page, 3).click()
  await expect(lines).toHaveText([/index\.html:12$/, /src\/app\.ts:3$/, /index\.html:60$/])
  await lines.nth(1).click()
  await expect(page.getByText('Second finding')).toBeVisible()
  await expect(page.getByText('First finding')).toBeHidden()
  await expect(page.getByText('Third finding')).toBeHidden()

  await bar(page, 3).click()
  await expect(lines).toHaveCount(0)
  await expect(page.getByText('Second finding')).toBeHidden()
})

test('a push is one line until a click, also with a comment group between two', async ({ context, page }) => {
  await mockFeed(
    context,
    [onPr('One'), onPr('Two'), onPr('Still open', { status: 'active' })],
    [
      { above: 0, commits: ['fix: the title\n\nWith a body', 'refactor: the footer'] },
      { above: 0, commits: ['docs: a word'] },
      { above: 2, commits: ['a', 'b', 'c', 'd', 'e', 'f'], hasMoreCommits: true },
    ],
  )
  await page.goto(PR)
  const push = line(page, 'Ana pushed 2 commits fix: the title, refactor: the footer')
  await expect(push).toHaveAttribute('aria-expanded', 'false')
  await expect(line(page, 'Ana pushed 1 commit docs: a word')).toBeVisible()
  await expect(line(page, 'Ana pushed 6+ commits a, b, c, d, e')).toBeVisible()
  await expect(native(page)).toHaveCount(0)
  await expect(page.locator('.iteration-commits-table:visible')).toHaveCount(0)

  const gapTo = async (next: Locator) => (await next.boundingBox())!.y - (await push.boundingBox())!.y - (await push.boundingBox())!.height
  expect(await gapTo(line(page, 'Ana pushed 1 commit docs: a word'))).toBe(4)

  await push.click()
  await expect(native(page)).toHaveText([/Ana pushed 2 commits/])
  await expect(page.locator('.commit-title:visible')).toHaveText([/fix: the title/, 'refactor: the footer'])
  await expect(push).toHaveAttribute('aria-expanded', 'true')
  await push.click()
  await expect(native(page)).toHaveCount(0)
})

test('a new target branch and resolved conflicts are no pushes, and stay in full', async ({ context, page }) => {
  await mockFeed(context, [onPr('Still open', { status: 'active' })], [
    { above: 0, commits: ['a commit'], reason: 16 },
    { above: 0, commits: [], reason: 32 },
  ])
  await page.goto(PR)
  await expect(native(page)).toHaveText([/Ana .*old.*new/, /Ana /])
  await expect(page.getByRole('button', { name: /^Ana pushed/ })).toHaveCount(0)
})

test('a comment folds when it is resolved, keeps a reply that is being written, and unfolds when it is active again', async ({ context, page }) => {
  const changes = await mockFeed(context, [
    onFile('/index.html', 40, 'Rename this', { status: 'active' }),
    onFile('/index.html', 12, 'First finding'),
    onFile('/README.md', 5, 'Second finding'),
  ])
  await page.goto(PR)
  await bar(page, 2).click()
  const card = page.locator('.activity-feed-list .bolt-card', { hasText: 'Rename this' })
  const setStatus = async (option: string) => {
    // The page closes its menu when it scrolls.
    await card.scrollIntoViewIfNeeded()
    await page.waitForTimeout(500)
    await card.getByRole('button', { name: /^State button/ }).click()
    await page.locator(option).click()
  }
  await card.getByPlaceholder('Write a reply...').click()
  await page.keyboard.type('Half a rep')
  await setStatus('#__bolt-fixed')

  // It joins the group under it, which the user has open.
  await expect(bar(page, 3)).toHaveAttribute('aria-expanded', 'true')
  expect(changes).toMatchObject([{ method: 'PATCH', body: { status: 2 } }])
  const renamed = line(page, 'index.html /index.html:40')
  await expect(renamed).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByText('Rename this')).toBeHidden()

  await expect(card.getByRole('textbox')).toBeHidden()

  await renamed.click()
  await expect(page.getByText('Rename this')).toBeVisible()
  await expect(card.getByRole('textbox')).toHaveValue('Half a rep')

  await setStatus('#__bolt-active')
  await expect(renamed).toHaveCount(0)
  await expect(page.getByText('Rename this')).toBeVisible()
  await expect(bar(page, 2)).toHaveAttribute('aria-expanded', 'true')
  await setStatus('#__bolt-fixed')
  await expect(renamed).toHaveAttribute('aria-expanded', 'false')
})

test('a link to a resolved comment opens it and scrolls to it', async ({ context, page }) => {
  await mockFeed(context, [
    ...Array.from({ length: 12 }, (_, index) => onFile('/index.html', index + 1, `Finding ${index}`, { status: index % 2 ? 'fixed' : 'active' })),
    onFile('/README.md', 4, 'Neighbour'),
    onFile('/README.md', 5, 'The one in the link', { id: 777 }),
  ])
  await page.goto(`${PR}?discussionId=777`)
  await expect(page.getByText('The one in the link')).toBeInViewport()
  await expect(line(page, 'README.md /README.md:4')).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByText('Neighbour')).toBeHidden()
  await page.waitForTimeout(1500)
  await expect(page.getByText('The one in the link')).toBeInViewport()
})

test('the native filter for resolved comments shows a line for each, not one bar', async ({ context, page }) => {
  await mockFeed(context, [onPr('One'), onPr('Two'), onPr('Three')])
  await page.goto(PR)
  await expect(bar(page, 3)).toBeVisible()
  await filterOf(page).click()
  await page.locator('#__bolt-resolved_comments').click()
  await expect(page.getByRole('button', { name: /^Ana (One|Two|Three)$/ })).toHaveCount(3)
  await expect(page.getByRole('button', { name: /resolved comments/ })).toHaveCount(0)
})

test('a run longer than what the page draws at once is one bar', async ({ context, page }) => {
  await mockFeed(context, Array.from({ length: 350 }, (_, index) => onPr(`Finding ${index}`)))
  await page.goto(PR)
  await expect(bar(page, 350)).toBeVisible()
  await expect(line(page, /^copilot pushed 1 commit/).last()).toBeVisible()
})

test('with the setting off, also while the page is open, every comment and push is in full', async ({ context, page }) => {
  await mockFeed(context, [onPr('One'), onPr('Two'), onPr('Still open', { status: 'active' })], [{ above: 0, commits: ['fix: the title'] }])
  await page.goto(PR)
  await expect(bar(page, 2)).toBeVisible()
  await expect(native(page)).toHaveCount(0)
  await saveSettings(context, { foldFeed: false })
  const thread = (text: string) => page.locator('.repos-discussion-thread', { hasText: text })
  await expect(thread('One')).toBeVisible()
  await expect(thread('Two')).toBeVisible()
  await expect(native(page).first()).toHaveText(/Ana pushed 1 commit/)
  await expect(bar(page, 2)).toHaveCount(0)
  await page.reload()
  await expect(thread('Two')).toBeVisible()
  await expect(bar(page, 2)).toHaveCount(0)
})

test('from the active comments, which open first, to everything: each resolved comment folds and the whole feed is there', async ({ context, page }) => {
  await saveSettings(context, { openActiveComments: true })
  await mockFeed(context, [
    onPr('Still open', { status: 'active' }),
    ...Array.from({ length: 350 }, (_, index) => onPr(`Finding ${index}`)),
  ])
  await page.goto(PR)
  await expect(filterOf(page)).toHaveText(/^Active comments/)
  await expect(page.getByRole('button', { name: /resolved comments/ })).toHaveCount(0)

  await filterOf(page).click()
  await page.locator('#__bolt-everything').click()
  await expect(bar(page, 350)).toBeVisible()
  // The page draws the text of a row only when it is near the window.
  await page.locator('.activity-feed-list > tbody > .bolt-timeline-row').last().scrollIntoViewIfNeeded()
  await expect(page.getByText('copilot created the pull request')).toBeVisible()
})
