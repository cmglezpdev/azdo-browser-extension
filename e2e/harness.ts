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
