import { storage } from 'wxt/utils/storage'
import type { Settings } from '@/app/settings'
import { getPullRequest, getThreads, setThreadStatus } from '@/azdo/client'
import type { PullRequest, Thread } from '@/domain/model'
import { isReviewBotSummary } from '@/domain/threads'

export interface ClosedSummary {
  pr: PullRequest
  thread: Thread
}

const threadKey = (pr: PullRequest, thread: Thread) => `${pr.repoId}:${pr.id}:${thread.id}`

/** Outlives the page, so a summary that somebody reopened stays open. One key per thread, so tabs never overwrite each other. */
const closedBefore = (key: string) => storage.defineItem<boolean>(`local:auto-closed:${key}`, { fallback: false })

const triedOnThisPage = new Set<string>()

export const isInScope = (pr: PullRequest, meId: string, scope: Settings['autoCloseBotSummaries']) =>
  pr.status === 'active' && (scope === 'all' || (scope === 'mine' && pr.author.id === meId))

/** True for a summary this page closes, or is closing now. False once somebody reopened it. */
export async function willClose(pr: PullRequest, thread: Thread, bots: string[]): Promise<boolean> {
  if (!isReviewBotSummary(thread, bots)) return false
  const key = threadKey(pr, thread)
  return triedOnThisPage.has(key) || !(await closedBefore(key).getValue())
}

/** Closes the bot summaries among `threads`, each at most once ever. Returns the ones it closed. */
export async function closeSummaries(pr: PullRequest, threads: Thread[], bots: string[]): Promise<ClosedSummary[]> {
  const untried = threads.filter((thread) => isReviewBotSummary(thread, bots) && !triedOnThisPage.has(threadKey(pr, thread)))
  if (untried.length === 0) return []
  for (const thread of untried) triedOnThisPage.add(threadKey(pr, thread))
  // Tabs take turns, so two tabs on one pull request do not both write.
  return navigator.locks.request('azx-auto-close', async () => {
    const reopened = await Promise.all(untried.map((thread) => closedBefore(threadKey(pr, thread)).getValue()))
    const wanted = new Set(untried.filter((_, index) => !reopened[index]).map((thread) => thread.id))
    if (wanted.size === 0) return []
    const [current, latest] = await Promise.all([getPullRequest(pr.repoRef, pr.id), getThreads(pr.repoRef, pr.id)])
    if (current.status !== 'active') return []
    const targets = latest.filter((thread) => wanted.has(thread.id) && isReviewBotSummary(thread, bots))
    return (await Promise.all(targets.map((thread) => close(pr, thread)))).flat()
  })
}

async function close(pr: PullRequest, thread: Thread): Promise<ClosedSummary[]> {
  const before = closedBefore(threadKey(pr, thread))
  await before.setValue(true)
  try {
    await setThreadStatus(pr.repoRef, pr.id, thread.id, 'closed')
    return [{ pr, thread }]
  } catch (error) {
    await before.removeValue()
    console.warn(`Refined AzDO could not close thread ${thread.id} on !${pr.id}`, error)
    return []
  }
}

export async function reopenSummaries(closed: ClosedSummary[]): Promise<void> {
  await Promise.all(
    closed.map(async ({ pr, thread }) => {
      const current = (await getThreads(pr.repoRef, pr.id)).find(({ id }) => id === thread.id)
      if (current?.status === 'closed') await setThreadStatus(pr.repoRef, pr.id, thread.id, 'active')
    }),
  )
}
