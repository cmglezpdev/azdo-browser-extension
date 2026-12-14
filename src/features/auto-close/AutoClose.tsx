import { useQueries } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { Settings } from '@/app/settings'
import { useToast } from '@/app/toast'
import { getThreads } from '@/azdo/client'
import { keys, queryClient, useActivePullRequests, useMe, usePullRequest } from '@/azdo/queries'
import type { PullRequest, RepoRef } from '@/domain/model'
import { closeSummaries, isInScope, reopenSummaries, type ClosedSummary } from './closeSummaries'

interface Props {
  repoRef: RepoRef
  settings: Settings
}

/** `prId` is null on the PR list, where this covers every active PR the user created. */
export function AutoClose({ repoRef, prId, settings }: Props & { prId: number | null }) {
  const isOn = settings.autoCloseBotSummaries !== 'off'
  const me = useMe(repoRef.orgUrl, isOn).data
  if (!me || !isOn) return null
  if (prId === null) return <OnList repoRef={repoRef} settings={settings} meId={me.id} />
  return <OnPullRequest repoRef={repoRef} prId={prId} settings={settings} meId={me.id} />
}

function OnPullRequest({ repoRef, prId, settings, meId }: Props & { prId: number; meId: string }) {
  const { data: pr } = usePullRequest(repoRef, prId)
  return pr && isInScope(pr, meId, settings.autoCloseBotSummaries) ? <Closer prs={[pr]} bots={settings.reviewBots} /> : null
}

function OnList({ repoRef, settings, meId }: Props & { meId: string }) {
  const { data: prs } = useActivePullRequests(repoRef)
  return <Closer prs={(prs ?? []).filter((pr) => isInScope(pr, meId, 'mine'))} bots={settings.reviewBots} />
}

function Closer({ prs, bots }: { prs: PullRequest[]; bots: string[] }) {
  const toast = useToast()
  const threads = useQueries({
    queries: prs.map((pr) => ({ queryKey: keys.threads(pr.repoRef, pr.id), queryFn: () => getThreads(pr.repoRef, pr.id) })),
    // Waits for every pull request, so one toast covers them all.
    combine: (results) => (results.some((result) => result.isPending) ? undefined : results.map((result) => result.data ?? [])),
  })

  useEffect(() => {
    if (!threads) return
    const refresh = (closed: ClosedSummary[]) =>
      new Set(closed.map(({ pr }) => pr)).forEach((pr) => void queryClient.invalidateQueries({ queryKey: keys.threads(pr.repoRef, pr.id) }))

    const undo = (closed: ClosedSummary[]) =>
      reopenSummaries(closed)
        .catch((error: Error) => toast({ text: `Could not reopen: ${error.message}` }))
        .finally(() => refresh(closed))

    const run = async () => {
      const attempts = prs.map((pr, index) =>
        closeSummaries(pr, threads[index] ?? [], bots).catch((error: unknown) => {
          console.warn(`Refined AzDO could not close bot summaries on !${pr.id}`, error)
          return []
        }),
      )
      const closed = (await Promise.all(attempts)).flat()
      if (closed.length === 0) return
      refresh(closed)
      toast({ text: describe(closed), action: { label: 'Undo', run: () => void undo(closed) } })
    }
    void run()
    // `threads` changes whenever `prs` does. `prs` itself is a new array on every render.
  }, [threads, bots, toast])

  return null
}

function describe(closed: ClosedSummary[]): string {
  const names = new Set(closed.map(({ thread }) => thread.comments[0].author.name))
  const prIds = new Set(closed.map(({ pr }) => pr.id))
  const bot = names.size === 1 ? [...names][0] : 'bot'
  const where = prIds.size === 1 ? `!${[...prIds][0]}` : `${prIds.size} pull requests`
  return `Closed ${closed.length} ${bot} ${closed.length === 1 ? 'summary' : 'summaries'} on ${where}`
}
