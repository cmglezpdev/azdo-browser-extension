import { useRef, useState } from 'react'
import { Slot, useAnchors, useDomValue } from '@/app/dom'
import { prUrl } from '@/app/route'
import type { Settings } from '@/app/settings'
import { useThreads } from '@/azdo/queries'
import type { PullRequest, Thread } from '@/domain/model'
import { describeThread, fillTemplate, pullRequestValues, type PromptPreset } from '@/domain/prompts'
import { isOpen } from '@/domain/threads'
import { CopiedTip, IconButton, useCopy } from './buttons'
import { Popover } from './Floating'
import { Menu } from './Menu'
import { threadUrl } from './threadUrl'

const THREAD = '.repos-discussion-thread'
const LINK_BUTTON = `.activity-feed-list ${THREAD} .repos-discussion-comment-header button:has(.ms-Icon--Link)`

/** A "Copy prompt" button on each open comment thread of the overview. */
export function ThreadPrompts({ pr, settings }: { pr: PullRequest; settings: Settings }) {
  const linkButtons = useAnchors(LINK_BUTTON)
  const { data: threads } = useThreads(pr.repoRef, pr.id)
  const presets = settings.prompts.filter((preset) => preset.kind === 'one-comment')
  if (!threads || presets.length === 0) return null
  // Replies have a link button too. The thread's own is the first.
  const firstOfThread = linkButtons.filter((button, index) => button.closest(THREAD) !== linkButtons[index - 1]?.closest(THREAD))
  return firstOfThread.map((button, index) => <ThreadPrompt key={index} linkButton={button} pr={pr} threads={threads} presets={presets} />)
}

/**
 * The page does not give the thread id. It gives the time of each comment to the millisecond, and so does the API.
 * Returns undefined when two threads match, rather than guess.
 */
function findThread(threads: Thread[], time: string | null): Thread | undefined {
  if (!time) return undefined
  const at = Date.parse(time)
  const matches = threads.filter((thread) => thread.comments.some((comment) => Date.parse(comment.date) === at))
  return matches.length === 1 ? matches[0] : undefined
}

interface ThreadPromptProps {
  linkButton: HTMLElement
  pr: PullRequest
  threads: Thread[]
  presets: PromptPreset[]
}

function ThreadPrompt({ linkButton, pr, threads, presets }: ThreadPromptProps) {
  const time = useDomValue(
    () => linkButton.closest(THREAD)?.querySelector('.repos-discussion-comment-header time')?.getAttribute('datetime') ?? null,
  )
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const { copied, copy } = useCopy()
  const thread = findThread(threads, time)
  if (!thread || !isOpen(thread)) return null

  const copyPrompt = (preset: PromptPreset) => {
    const comment = describeThread(thread, threadUrl(pr, thread))
    copy(fillTemplate(preset.template, { ...pullRequestValues(pr, prUrl(pr.repoRef, pr.id)), comment }))
    setOpen(false)
  }
  const [only, ...others] = presets
  return (
    <Slot anchor={linkButton} place="before" className="azx-thread-prompt">
      <div ref={ref}>
        <IconButton
          icon="Copy"
          label="Copy prompt"
          expanded={others.length > 0 ? open : undefined}
          onClick={() => (others.length > 0 ? setOpen(!open) : copyPrompt(only!))}
        />
      </div>
      {open && (
        <Popover anchor={ref.current!} align="end" label="Copy prompt" className="azx-menu-popover" onClose={() => setOpen(false)}>
          <Menu label="Copy prompt" entries={presets.map((preset) => ({ id: preset.id, label: preset.label, run: () => copyPrompt(preset) }))} />
        </Popover>
      )}
      {copied && <CopiedTip anchor={ref.current!} text="Prompt copied!" />}
    </Slot>
  )
}
