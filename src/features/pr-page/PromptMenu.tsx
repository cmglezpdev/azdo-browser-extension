import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Slot, useAnchors } from '@/app/dom'
import { prUrl } from '@/app/route'
import type { Settings } from '@/app/settings'
import { AzdoError, getFailedChecks } from '@/azdo/client'
import { useMe, useThreads } from '@/azdo/queries'
import type { PullRequest } from '@/domain/model'
import { describeFailures, describeThreads, fillTemplate, pullRequestValues, threadsToResolve, type PromptPreset } from '@/domain/prompts'
import { CopiedTip, useCopy } from './buttons'
import { Popover } from './Floating'
import { Menu } from './Menu'
import { threadUrl } from './threadUrl'

const isForWholePr = (preset: PromptPreset) => preset.kind === 'failing-build' || preset.kind === 'all-comments'

/** "Copy prompt" in the header: prompts about the failing build and about all open comments. */
export function PromptMenu({ pr, settings }: { pr: PullRequest; settings: Settings }) {
  const [titleRow] = useAnchors('.repos-pr-header .repos-pr-title-row')
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const { copied, copy } = useCopy()
  const presets = settings.prompts.filter(isForWholePr)
  if (!titleRow || presets.length === 0) return null
  return (
    <Slot anchor={titleRow} place="after" className="azx-prompt-menu">
      <div ref={ref} className="bolt-expandable-button">
        <button
          type="button"
          aria-haspopup="true"
          aria-expanded={open}
          className="bolt-button enabled bolt-focus-treatment"
          onClick={() => setOpen(!open)}
        >
          Copy prompt
          <span className="fluent-icons-enabled">
            <span aria-hidden="true" className="icon-right font-weight-normal flex-noshrink fabric-icon ms-Icon--ChevronDownMed small" />
          </span>
        </button>
      </div>
      {open && (
        <Popover anchor={ref.current!} align="end" label="Copy prompt" className="azx-menu-popover" onClose={() => setOpen(false)}>
          <Entries
            pr={pr}
            bots={settings.reviewBots}
            presets={presets}
            onPick={(prompt) => {
              copy(prompt)
              setOpen(false)
              ref.current?.querySelector('button')?.focus()
            }}
          />
        </Popover>
      )}
      {copied && <CopiedTip anchor={ref.current!} text="Prompt copied!" />}
    </Slot>
  )
}

interface EntriesProps {
  pr: PullRequest
  bots: string[]
  presets: PromptPreset[]
  onPick: (prompt: string) => void
}

type Subject = { text: string } | { missing: string }

function Entries({ pr, bots, presets, onPick }: EntriesProps) {
  const needs = (kind: PromptPreset['kind']) => presets.some((preset) => preset.kind === kind)
  const me = useMe(pr.repoRef.orgUrl)
  const threads = useThreads(pr.repoRef, pr.id)
  const failures = useQuery({
    queryKey: ['failed-checks', pr.repoRef, pr.id],
    queryFn: () => getFailedChecks(pr),
    enabled: needs('failing-build'),
  })

  const failingBuild = (): Subject => {
    if (failures.error) return { missing: failures.error instanceof AzdoError && failures.error.status === 401 ? 'Sign in to see the builds' : failures.error.message }
    if (!failures.data) return { missing: 'Checking the builds…' }
    return failures.data.length > 0 ? { text: describeFailures(failures.data) } : { missing: 'No failing build' }
  }
  const allComments = (): Subject => {
    if (threads.error) return { missing: threads.error.message }
    if (!threads.data || me.isPending) return { missing: 'Reading the comments…' }
    const open = threadsToResolve(threads.data, me.data?.id ?? null, bots)
    return open.length > 0 ? { text: describeThreads(open, (thread) => threadUrl(pr, thread)) } : { missing: 'No active comments' }
  }
  const subjects = { 'failing-build': failingBuild(), 'all-comments': allComments() }

  return (
    <Menu
      label="Copy prompt"
      entries={presets.map((preset) => {
        const subject = subjects[preset.kind as keyof typeof subjects]
        const values = { ...pullRequestValues(pr, prUrl(pr.repoRef, pr.id)) }
        return {
          id: preset.id,
          label: preset.label,
          disabled: 'missing' in subject ? subject.missing : undefined,
          run: () => 'text' in subject && onPick(fillTemplate(preset.template, { ...values, failures: subject.text, comments: subject.text })),
        }
      })}
    />
  )
}
