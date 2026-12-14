import type { BrowserContext, Page } from '@playwright/test'
import { expect, LIVE, mockJson, rawThread, signInAs, test, type Captured } from './harness'

const PR = `${LIVE.repo}/pullrequest/${LIVE.prId}`
const ME = LIVE.authorId

const HUE = 'https://dev.azure.com/consultations/hue_out_there/_git/hue_out_there/pullrequest'
const OPEN = `- [hue_out_there !38](${HUE}/38)`
const MERGED = `- [hue_out_there !39](${HUE}/39)`
const ABANDONED = '- [test !1](https://dev.azure.com/oocx/test/_git/test/pullrequest/1)'
const SAME_REPO = `- [repo-demo-02 !7](${LIVE.repo}/pullrequest/7)`

const listOf = (...lines: string[]) => `**Waiting on**\n\n${lines.join('\n') || 'Nothing right now.'}\n\n<!-- azx:waiting-on -->`

type RawThread = ReturnType<typeof rawThread>

async function serveThreads(context: BrowserContext, threads: RawThread[]): Promise<{ writes: Captured[]; refuse: (message: string | null) => void }> {
  const writes: Captured[] = []
  let refusal: string | null = null
  await context.route(/pullRequests\/6\/threads/, async (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: { value: threads } })
    const body = request.postDataJSON() as any
    writes.push({ method: request.method(), url: new URL(request.url()).pathname, body })
    if (refusal) return route.fulfill({ status: 403, json: { message: refusal } })
    const threadId = Number(/threads\/(\d+)/.exec(request.url())?.[1])
    if (request.method() === 'POST') threads.push(rawThread(ME, body.comments[0].content, { status: body.status }))
    else threads.find(({ id }) => id === threadId)!.comments[0]!.content = body.content
    await route.fulfill({ json: {} })
  })
  return { writes, refuse: (message) => (refusal = message) }
}

const THREADS = '/nekoiru/agentic-azure-devops/_apis/git/repositories/repo-demo-02/pullRequests/6/threads'
const created = (content: string) => ({
  method: 'POST',
  url: THREADS,
  body: { status: 'closed', comments: [{ parentCommentId: 0, commentType: 'text', content }] },
})
const updated = (threadId: number, content: string) => ({ method: 'PATCH', url: `${THREADS}/${threadId}/comments/1`, body: { content } })

async function signOutOfConsultations(context: BrowserContext): Promise<() => Promise<void>> {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  await worker.evaluate(() => {
    const scope = globalThis as any
    scope.realFetch = scope.fetch
    scope.fetch = (url: string, init: unknown) =>
      url.startsWith('https://consultations.') ? Promise.resolve(Response.json({ message: 'TF400813' }, { status: 401 })) : scope.realFetch(url, init)
  })
  return () => worker.evaluate(() => void ((globalThis as any).fetch = (globalThis as any).realFetch))
}

async function mockPr(context: BrowserContext, over: object) {
  const live = (await (await context.request.get(`${LIVE.repo.replace('_git', '_apis/git/repositories')}/pullRequests/6?api-version=7.1`)).json()) as object
  await mockJson(context, /pullRequests\/6\?/, () => ({ ...live, ...over }))
}

const panel = (page: Page) => page.locator('.azx-waiting')
const rows = (page: Page) => panel(page).getByRole('listitem')
const summary = (page: Page) => panel(page).locator('.azx-waiting-count')
const plus = (page: Page) => panel(page).getByRole('button', { name: 'Add a pull request' })
const popover = (page: Page) => page.getByRole('dialog', { name: 'Add a pull request' })
const input = (page: Page) => page.getByRole('textbox', { name: 'Pull request link or number' })

test('shows the live status of pull requests in two other organizations, open ones first and merged ones folded', async ({ context, page }) => {
  await signInAs(context, ME)
  await serveThreads(context, [rawThread(ME, listOf(MERGED, ABANDONED, OPEN), { status: 'closed' })])
  await page.goto(PR)

  await expect(summary(page)).toHaveText('1 open, 1 abandoned, 1 merged')
  await expect(rows(page)).toHaveText([/^!38 sa-light-settings-routeActive · hue_out_there · \S/, /^!1 Updated README\.mdAbandoned · test · \S/])
  const fold = panel(page).getByRole('button', { name: '1 merged' })
  await expect(fold).toHaveAttribute('aria-expanded', 'false')
  await fold.click()
  await expect(fold).toHaveAttribute('aria-expanded', 'true')
  await expect(rows(page).last()).toHaveText(/^!39 minor route change to main\.jsMerged · hue_out_there · \S/)

  await expect(rows(page).first().getByRole('link')).toHaveAttribute(
    'href',
    'https://consultations.visualstudio.com/hue_out_there/_git/hue_out_there/pullrequest/38',
  )
  await page.locator('#__bolt-tab-files').click()
  await expect(panel(page)).toHaveCount(0)
})

test('says when all of them are merged, and when one cannot be read', async ({ context, page }) => {
  await signInAs(context, ME)
  const list = rawThread(ME, listOf(MERGED))
  await serveThreads(context, [list])
  await page.goto(PR)
  await expect(summary(page)).toHaveText('All merged')
  await expect(rows(page)).toHaveCount(0)

  list.comments[0]!.content = listOf(MERGED, `- [hue_out_there !99999](${HUE}/99999)`)
  await page.reload()
  await expect(summary(page)).toHaveText('1 unknown, 1 merged')
  await expect(rows(page)).toHaveText(['!99999 hue_out_thereNot found, or you have no access'])
})

test('signed out of an organization, says so, and shows the status when the user comes back from the sign-in', async ({ context, page }) => {
  await signInAs(context, ME)
  await serveThreads(context, [rawThread(ME, listOf(OPEN, MERGED, ABANDONED))])
  const signIn = await signOutOfConsultations(context)
  await page.goto(PR)
  await expect(summary(page)).toHaveText('1 abandoned, 2 unknown')
  await expect(rows(page)).toHaveText([/^!1 /, '!38 hue_out_thereStatus unknown', '!39 hue_out_thereStatus unknown'])
  await expect(panel(page)).toContainText('Sign in to consultations to see 2 statuses')
  const link = panel(page).getByRole('link', { name: 'Sign in to consultations' })
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('href', 'https://consultations.visualstudio.com/hue_out_there/_git/hue_out_there/pullrequest/38')

  await signIn()
  // Playwright keeps every tab visible, so this stands for the return to the tab.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
  await expect(summary(page)).toHaveText('1 open, 1 abandoned, 1 merged')
  await expect(panel(page)).not.toContainText('Sign in')
})

test('adds by link and by number, each once, and offers the linked ones', async ({ context, page }) => {
  await signInAs(context, ME)
  const threads = [rawThread('Ana', `Goes after ${HUE}/39, not after ${PR}`)]
  const { writes } = await serveThreads(context, threads)
  await page.goto(PR)
  await expect(panel(page)).toContainText('No pull requests')

  await plus(page).click()
  await expect(input(page)).toBeFocused()
  const linked = popover(page).getByRole('list', { name: 'Linked in this pull request' })
  await expect(linked.getByRole('listitem')).toHaveText([/^!39 minor route change to main\.jsMerged/])
  expect(writes).toEqual([])

  await input(page).fill('https://consultations.visualstudio.com/hue_out_there/_git/hue_out_there/pullRequest/38?_a=files')
  await expect(popover(page).getByRole('list', { name: 'Found' })).toHaveText(/^!38 sa-light-settings-routeActive · hue_out_there/)
  await input(page).press('Enter')
  await expect(popover(page).getByRole('status')).toHaveText('Added !38.')
  await expect(input(page)).toBeFocused()
  await expect(input(page)).toHaveValue('')
  await expect(summary(page)).toHaveText('1 open')
  expect(writes).toEqual([created(listOf(OPEN))])
  const listId = threads.at(-1)!.id

  await input(page).fill('!7')
  await popover(page).getByRole('button', { name: 'Add !7 to the list' }).click()
  await expect(rows(page).filter({ hasText: '!7 ' })).toHaveCount(1)
  expect(writes.slice(1)).toEqual([updated(listId, listOf(OPEN, SAME_REPO))])

  await linked.getByRole('button', { name: 'Add !39 to the list' }).click()
  await expect(linked).toHaveCount(0)
  await expect(input(page)).toBeFocused()
  expect(writes.slice(2)).toEqual([updated(listId, listOf(OPEN, SAME_REPO, MERGED))])

  const message = popover(page).getByRole('status')
  await input(page).fill('!7')
  await expect(message).toHaveText('!7 is already in the list.')
  await input(page).press('Enter')
  await input(page).fill(PR)
  await expect(message).toHaveText('This is the pull request you are on.')
  await input(page).fill('the core one')
  await expect(message).toHaveText('This is not a link to a pull request, or a number such as !123.')
  await page.keyboard.press('Escape')
  await expect(popover(page)).toHaveCount(0)
  await expect(plus(page)).toBeFocused()
  expect(writes).toHaveLength(3)
})

test('writes nothing when another tab added the same one first', async ({ context, page }) => {
  await signInAs(context, ME)
  const threads: RawThread[] = []
  const { writes } = await serveThreads(context, threads)
  await page.goto(PR)
  await plus(page).click()
  await input(page).fill(`${HUE}/38`)
  const add = popover(page).getByRole('button', { name: 'Add !38 to the list' })
  await expect(add).toBeVisible()
  threads.push(rawThread(ME, listOf(OPEN)))
  await add.click()
  await expect(rows(page)).toHaveText([/^!38 /])
  expect(writes).toEqual([])
})

test('adds one from an organization that the user is signed out of', async ({ context, page }) => {
  await signInAs(context, ME)
  const { writes } = await serveThreads(context, [])
  await signOutOfConsultations(context)
  await page.goto(PR)
  await plus(page).click()
  await input(page).fill(`${HUE}/38`)
  await expect(popover(page).getByRole('list', { name: 'Found' })).toHaveText(/^!38 hue_out_thereStatus unknown/)
  await expect(popover(page).getByRole('link', { name: 'Sign in to consultations' })).toHaveAttribute('href', /^https:\/\/consultations\.visualstudio\.com\/.*\/pullrequest\/38$/)
  await popover(page).getByRole('button', { name: 'Add !38 to the list' }).click()
  await expect(panel(page)).toContainText('Sign in to consultations to see 1 status')
  expect(writes).toEqual([created(listOf(OPEN))])
})

test('removes with an undo, and keeps the notes that somebody typed', async ({ context, page }) => {
  await signInAs(context, ME)
  const noted = listOf(`${OPEN} needs a release`, ABANDONED, '', 'Ask before Friday.')
  const { writes } = await serveThreads(context, [rawThread(ME, noted, { id: 501 })])
  await page.goto(PR)
  const remove = (id: number) => panel(page).getByRole('button', { name: `Remove !${id} from the list` })
  await remove(38).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Removed !38 from the list')).toBeVisible()
  await expect(rows(page)).toHaveText([/^!1 /])
  await expect(remove(1)).toBeFocused()
  expect(writes).toEqual([updated(501, listOf(ABANDONED, '', 'Ask before Friday.'))])

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(rows(page)).toHaveText([/^!38 /, /^!1 /])
  expect(writes.slice(1)).toEqual([updated(501, noted)])

  await remove(1).click()
  await expect(rows(page)).toHaveCount(1)
  await remove(38).click()
  await expect(panel(page)).toContainText('No pull requests')
  await expect(plus(page)).toBeFocused()
  expect(writes.slice(2)).toEqual([
    updated(501, listOf(`${OPEN} needs a release`, '', 'Ask before Friday.')),
    updated(501, listOf('Nothing right now.', '', 'Ask before Friday.')),
  ])
})

test('shows the entries of a colleague, and lets the user remove only their own', async ({ context, page }) => {
  await signInAs(context, ME)
  const { writes } = await serveThreads(context, [rawThread('Ana', listOf(OPEN, ABANDONED), { id: 601 }), rawThread(ME, listOf(ABANDONED), { id: 602 })])
  await page.goto(PR)
  await expect(rows(page)).toHaveText([/^!38 /, /^!1 /])
  await expect(panel(page).getByRole('button', { name: /^Remove/ })).toHaveCount(1)

  await plus(page).click()
  await input(page).fill('!7')
  await popover(page).getByRole('button', { name: 'Add !7 to the list' }).click()
  await expect(rows(page)).toHaveCount(3)
  expect(writes).toEqual([updated(602, listOf(ABANDONED, SAME_REPO))])
})

test('a refused write shows why and changes nothing', async ({ context, page }) => {
  await signInAs(context, ME)
  const message = 'TF401027: You need the permission to contribute to pull requests.'
  const { writes, refuse } = await serveThreads(context, [rawThread(ME, listOf(OPEN))])
  refuse(message)
  await page.goto(PR)
  await panel(page).getByRole('button', { name: 'Remove !38 from the list' }).click()
  await expect(page.getByText(`Could not remove !38: ${message}`)).toBeVisible()

  await plus(page).click()
  await input(page).fill(`${HUE}/39`)
  await popover(page).getByRole('button', { name: 'Add !39 to the list' }).click()
  await expect(popover(page).getByRole('alert')).toHaveText(message)
  await expect(input(page)).toHaveValue(`${HUE}/39`)
  await expect(rows(page)).toHaveText([/^!38 /])
  await expect(summary(page)).toHaveText('1 open')
  expect(writes).toHaveLength(2)
})

test('a visitor reads the list but cannot change it, and sees no section when it is empty', async ({ context, page }) => {
  const threads = [rawThread(ME, listOf(OPEN))]
  await serveThreads(context, threads)
  await page.goto(PR)
  await expect(rows(page)).toHaveText([/^!38 sa-light-settings-routeActive/])
  await expect(panel(page).getByRole('button')).toHaveCount(0)

  threads.length = 0
  await page.reload()
  await expect(page.getByRole('button', { name: 'Copy target branch' })).toBeVisible()
  await page.waitForTimeout(2500)
  await expect(panel(page)).toHaveCount(0)
})

test('the list of a completed pull request is read-only', async ({ context, page }) => {
  await signInAs(context, ME)
  await serveThreads(context, [rawThread(ME, listOf(OPEN))])
  await mockPr(context, { status: 'completed' })
  await page.goto(PR)
  await expect(rows(page)).toHaveText([/^!38 /])
  await expect(panel(page).getByRole('button')).toHaveCount(0)
})

test('lists what the author links to, without a write, and keeps out what the user removed', async ({ context, page }) => {
  await signInAs(context, ME)
  const { writes } = await serveThreads(context, [rawThread(ME, `Also after ${HUE}/39`), rawThread('Ana', `Like ${LIVE.repo}/pullrequest/7`)])
  const pr = { description: `Goes after [the route one](${HUE}/38) and https://dev.azure.com/oocx/test/_git/test/pullrequest/1` }
  await mockPr(context, pr)
  await page.goto(PR)
  await expect(summary(page)).toHaveText('1 open, 1 abandoned, 1 merged')
  await expect(rows(page)).toHaveText([/^!38 /, /^!1 /])
  expect(writes).toEqual([])

  const remove = panel(page).getByRole('button', { name: 'Remove !38 from the list' })
  await remove.click()
  await expect(rows(page)).toHaveText([/^!1 /])
  const crossedOut = OPEN.replace(/\[.*/, '~~$&~~')
  expect(writes).toEqual([created(listOf(crossedOut))])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(rows(page)).toHaveText([/^!38 /, /^!1 /])
  await remove.click()
  await expect(rows(page)).toHaveText([/^!1 /])

  await page.reload()
  await expect(rows(page)).toHaveText([/^!1 /])
  await plus(page).click()
  await expect(popover(page).getByRole('listitem')).toHaveText([/^!38 /, /^!7 /])
  await popover(page).getByRole('button', { name: 'Add !38 to the list' }).click()
  await expect(rows(page)).toHaveText([/^!38 /, /^!1 /])
})

test('follows the description when a link is taken out of it', async ({ context, page }) => {
  await serveThreads(context, [])
  const pr = { description: `After ${HUE}/38 and https://dev.azure.com/oocx/test/_git/test/pullrequest/1` }
  await mockPr(context, pr)
  await page.goto(PR)
  await expect(rows(page)).toHaveText([/^!38 /, /^!1 /])
  await expect(panel(page).getByRole('button')).toHaveCount(0)
  pr.description = `After ${HUE}/38`
  await page.reload()
  await expect(rows(page)).toHaveText([/^!38 /])
})
