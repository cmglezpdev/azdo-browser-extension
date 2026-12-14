import { useEffect, useRef } from 'react'
import { useAnchors } from '@/app/dom'
import type { Settings } from '@/app/settings'
import { useMe, useThreads } from '@/azdo/queries'
import type { PullRequest, Thread } from '@/domain/model'
import { isOpen } from '@/domain/threads'
import { isInScope, willClose } from '@/features/auto-close/closeSummaries'

const EVERYTHING = '#__bolt-everything'
const ACTIVE_COMMENTS = '#__bolt-active_comments'
const HIDE_MENU = 'azx-filtering'

/** Opens the discussion on "Active comments" when there are some. Acts once per visit, and never after the user touched the filter. */
export function DefaultFilter({ pr, settings }: { pr: PullRequest; settings: Settings }) {
  const [button] = useAnchors('.repos-activity-filter-dropdown > button')
  const me = useMe(pr.repoRef.orgUrl)
  const { data: threads } = useThreads(pr.repoRef, pr.id)
  const decided = useRef(new URL(location.href).searchParams.has('discussionId'))

  useEffect(() => {
    if (!button) return
    const leaveToUser = (event: Event) => {
      if (event.isTrusted) decided.current = true
    }
    const events = ['pointerdown', 'keydown']
    events.forEach((type) => button.addEventListener(type, leaveToUser))
    return () => events.forEach((type) => button.removeEventListener(type, leaveToUser))
  }, [button])

  useEffect(() => {
    if (!button || !threads || me.isPending || decided.current) return
    void (async () => {
      const closes = Boolean(me.data && isInScope(pr, me.data.id, settings.autoCloseBotSummaries))
      const stays = async (thread: Thread) => isOpen(thread) && !(closes && (await willClose(pr, thread, settings.reviewBots)))
      const open = (await Promise.all(threads.map(stays))).some(Boolean)
      if (decided.current) return
      decided.current = true
      if (open) await showActiveComments(button)
    })()
  }, [button, threads, me.isPending, me.data, pr, settings])

  return null
}

/** The page has no other way to set the filter than its menu. The menu stays invisible while this clicks through it. */
async function showActiveComments(button: HTMLElement) {
  document.documentElement.classList.add(HIDE_MENU)
  try {
    button.click()
    const everything = await appears(EVERYTHING)
    const option = document.querySelector<HTMLElement>(ACTIVE_COMMENTS)
    if (everything?.getAttribute('aria-selected') === 'true' && option) option.click()
    else if (everything) button.click()
    await disappears(EVERYTHING)
  } finally {
    document.documentElement.classList.remove(HIDE_MENU)
  }
}

const FRAMES = 60

async function appears(selector: string): Promise<Element | null> {
  for (let frame = 0; frame < FRAMES; frame++) {
    const element = document.querySelector(selector)
    if (element) return element
    await new Promise(requestAnimationFrame)
  }
  return null
}

async function disappears(selector: string): Promise<void> {
  for (let frame = 0; frame < FRAMES && document.querySelector(selector); frame++) await new Promise(requestAnimationFrame)
}
