import { join } from 'node:path'
import { test as base, chromium, type BrowserContext, type Page } from '@playwright/test'
import type { Settings } from '../src/app/settings'

/**
 * Loads the built extension and opens real pull requests in public Azure DevOps projects, so the tests run
 * against the page Microsoft ships today. Nobody is signed in there. Tests that need a user, a bot comment or
 * a write answer those API calls themselves with `mockJson`.
 */
export const LIVE = {
  repo: 'https://dev.azure.com/nekoiru/agentic-azure-devops/_git/repo-demo-02',
  /** Active. 3 changed files, 18 active threads, `workitem-5-create-beautiful-webpage` into `main`. */
  prId: 6,
  authorId: 'e812a807-4726-692a-a191-8e643c43f075',
}

const OUT_DIR = process.env.AZX_OUT_DIR ?? '.output'

export const test = base.extend<{ context: BrowserContext; page: Page }>({
  context: async ({}, use) => {
    const extension = join(process.cwd(), OUT_DIR, 'chrome-mv3')
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      viewport: { width: 1500, height: 950 },
      permissions: ['clipboard-read', 'clipboard-write'],
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    })
    await use(context)
    await context.close()
  },
  page: async ({ context }, use) => {
    await use(context.pages()[0] ?? (await context.newPage()))
  },
})

export { expect } from '@playwright/test'

export interface Captured {
  method: string
  url: string
  body: unknown
}

/** Answers every call to `url` with `json`, or with what `json` returns. Returns the calls it answered. */
export async function mockJson(context: BrowserContext, url: RegExp, json: unknown | ((call: Captured) => unknown)): Promise<Captured[]> {
  const calls: Captured[] = []
  await context.route(url, async (route) => {
    const request = route.request()
    const call = { method: request.method(), url: request.url(), body: request.postDataJSON() as unknown }
    calls.push(call)
    await route.fulfill({ json: typeof json === 'function' ? (json as (call: Captured) => unknown)(call) : json })
  })
  return calls
}

export const signInAs = (context: BrowserContext, id: string, name = 'Test User') =>
  mockJson(context, /_apis\/connectionData/, { authenticatedUser: { id, providerDisplayName: name, descriptor: `aad.${id}` } })

/** Saves settings the way the settings page does, in the one part that a short value needs. */
export async function saveSettings(context: BrowserContext, settings: Partial<Settings>) {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  const items = Object.entries(settings).flatMap(([name, value]) => [
    [`settings.${name}`, 1],
    [`settings.${name}.0`, JSON.stringify(value)],
  ])
  await worker.evaluate((stored) => (globalThis as any).chrome.storage.sync.set(stored), Object.fromEntries(items))
}

let nextThreadId = 900_000

/** A thread in the shape the Azure DevOps API returns. */
export function rawThread(author: string, content: string, over: Record<string, unknown> = {}) {
  return {
    id: nextThreadId++,
    status: 'active',
    threadContext: null,
    comments: [
      {
        id: 1,
        commentType: 'text',
        content,
        publishedDate: '2026-12-11T10:00:00Z',
        author: { id: author, displayName: author },
      },
    ],
    ...over,
  }
}

export interface ListedPr {
  id: number
  /** The signed-in user when left out. */
  author?: string
  tags?: string[]
  conflicts?: boolean
  updatedDaysAgo?: number
  threads?: unknown[]
  /** The signed-in user's vote. Azure DevOps sorts "Assigned to me" into tabs by it. */
  vote?: number
}

/** The id that the page itself uses for an anonymous visitor. */
export const LIST_USER = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'

const PAGE_SIZE = 50
const DAY_MS = 24 * 60 * 60 * 1000
const LIST_DATA = 'ms.vss-code-web.prs-list-data-provider'
const STATS_DATA = 'ms.vss-code-web.pullrequests-artifact-stats-data-provider'
const listedRepo = {
  id: '5bf16e30-9fb4-45a3-a103-10a8f930c66c',
  name: 'repo-demo-02',
  project: { id: '5f1340e4-4ead-4d08-8846-6417a8c4050b', name: 'agentic-azure-devops' },
}

/** `forPage` gives the numbers and dates that the page asks for. The public API has names and ISO dates. */
function rawListedPr({ id, author = LIST_USER, tags, conflicts = false, vote }: ListedPr, forPage: boolean) {
  const created = Date.parse('2026-01-01T10:00:00Z')
  return {
    pullRequestId: id,
    codeReviewId: id,
    title: `Pull request ${id}`,
    repository: listedRepo,
    status: forPage ? 1 : 'active',
    mergeStatus: forPage ? (conflicts ? 2 : 3) : conflicts ? 'conflicts' : 'succeeded',
    createdBy: { id: author, displayName: author === LIST_USER ? 'Me' : author },
    creationDate: forPage ? `/Date(${created})/` : new Date(created).toISOString(),
    sourceRefName: `refs/heads/pr-${id}`,
    targetRefName: 'refs/heads/main',
    reviewers: vote === undefined ? [] : [{ id: LIST_USER, displayName: 'Me', vote }],
    labels: tags?.map((name) => ({ id: name, name, active: true })),
    isDraft: false,
    supportsIterations: true,
  }
}

/**
 * Signs in on the PR list with these PRs: `mine` and `assigned` are its two sections on Mine, `active` is the
 * Active tab. Returns the pages that the page asked for on its other tabs.
 */
export async function mockPrList(
  context: BrowserContext,
  { mine = [], assigned = [], active = [] }: Partial<Record<'mine' | 'assigned' | 'active', ListedPr[]>>,
): Promise<Captured[]> {
  const all = new Map([...mine, ...assigned, ...active].map((pr) => [pr.id, pr]))
  await signInAs(context, LIST_USER, 'Me')
  await context.route(/_git\/repo-demo-02\/pullrequests/, async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replace('"ms.vss-web.user-claims-data":{', '"ms.vss-web.user-claims-data":{"member":true,')
    await route.fulfill({ response, body })
  })
  const asPage = (json: unknown) => ({ contentType: 'application/json', body: JSON.stringify(json).replace(/\/Date\((\d+)\)\//g, '\\/Date($1)\\/') })
  await context.route(/HierarchyQuery/, (route) => {
    const { contributionIds, dataProviderContext } = route.request().postDataJSON() as {
      contributionIds: string[]
      dataProviderContext: { properties: { artifactIds: { artifactId: string }[] } }
    }
    if (contributionIds.includes(LIST_DATA)) {
      const queries = [
        { id: 'createdByMe', title: 'Created by me', status: 1, authorId: LIST_USER },
        { id: 'assignedToMe', title: 'Assigned to me', status: 1, groupByVote: true },
      ]
      const queryResults = Object.fromEntries([mine, assigned].map((prs, index) => [queries[index]!.id, { ids: prs.map(({ id }) => id), hasMore: false }]))
      const pullRequests = Object.fromEntries([...all].map(([id, pr]) => [id, rawListedPr(pr, true)]))
      return route.fulfill(asPage({ dataProviders: { [LIST_DATA]: { queries, queryResults, pullRequests } } }))
    }
    if (!contributionIds.includes(STATS_DATA)) return route.continue()
    const stats = dataProviderContext.properties.artifactIds.map((artifact) => {
      const pr = all.get(Number(/\d+$/.exec(artifact.artifactId)![0]))
      const lastUpdatedDate = `/Date(${Date.now() - (pr?.updatedDaysAgo ?? 0) * DAY_MS - 60_000})/`
      return { ...artifact, pullRequestArtifactId: artifact.artifactId, commentsCount: pr?.threads?.length ?? 0, activeCommentsCount: 0, newThreadsCount: null, lastUpdatedDate }
    })
    return route.fulfill(asPage({ dataProviders: { [STATS_DATA]: { 'TFS.VersionControl.PullRequestListArtifactStatsProvider.artifactStats': stats } } }))
  })
  const pages: Captured[] = []
  await context.route(/pullRequests\?searchCriteria\.status=\d/i, (route) => {
    const url = route.request().url()
    pages.push({ method: 'GET', url, body: null })
    const skip = Number(new URL(url).searchParams.get('$skip'))
    return route.fulfill(asPage(active.slice(skip, skip + PAGE_SIZE).map((pr) => rawListedPr(pr, true))))
  })
  // The API stops at 200, as the real one does.
  await mockJson(context, /pullrequests\?searchCriteria\.status=active/, { value: [...all.values()].slice(0, 200).map((pr) => rawListedPr(pr, false)) })
  await mockJson(context, /pullRequests\/\d+\?/, ({ url }: Captured) => rawListedPr(all.get(prIdOf(url))!, false))
  await mockJson(context, /pullRequests\/\d+\/threads/, ({ url }: Captured) => ({ value: all.get(prIdOf(url))?.threads ?? [] }))
  return pages
}

const prIdOf = (url: string) => Number(/pullRequests\/(\d+)/.exec(url)![1])

/** Switches the open page to the Dark theme of Azure DevOps, which anonymous visitors have no menu for. */
export const useDarkTheme = (page: Page) =>
  page.evaluate(() => {
    const element = document.querySelector('.bolt-page, .repos-pr-header, .repos-pr-list')!
    const key = Object.keys(element).find((name) => /^__react(Fiber|InternalInstance)/.test(name))!
    let fiber = (element as any)[key]
    while (!fiber.memoizedProps?.pageContext && !fiber.stateNode?.context?.pageContext) fiber = fiber.return
    const { pageContext } = fiber.memoizedProps?.pageContext ? fiber.memoizedProps : fiber.stateNode.context
    const themes = pageContext.getService('IVssThemeService')
    themes.applyTheme(themes.getTheme('ms.vss-web.vsts-theme-dark'))
  })
