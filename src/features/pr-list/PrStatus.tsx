import { useState, type ReactNode } from 'react'
import { Slot } from '@/app/dom'
import { buildUrl } from '@/azdo/client'
import { useChecks, usePullRequest, useRuns } from '@/azdo/queries'
import type { PullRequest, RepoRef } from '@/domain/model'
import { byKind, CHECK_TONE, isBuilding, STAGE_TONE, summarize, type CheckState, type StageState, type StatusKey, type Tone } from '@/domain/prStatus'
import { HoverCard } from './HoverCard'
import { useRowPrId } from './row'

interface RowProps {
  title: HTMLElement
  repoRef: RepoRef
  /** The active PRs, by id. */
  prs: ReadonlyMap<number, PullRequest>
  /** False when the active list was cut, so a row missing from it can still be active. */
  complete: boolean
  /** The statuses that the user chose not to see. */
  hidden: readonly StatusKey[]
}

export function PrStatus({ title, repoRef, prs, complete, hidden }: RowProps) {
  const prId = useRowPrId(title)
  const listed = prId === null ? undefined : prs.get(prId)
  const { data: fetched } = usePullRequest(repoRef, prId ?? 0, prId !== null && !listed && !complete)
  const pr = listed ?? fetched
  return pr?.status === 'active' ? <RowStatus key={pr.id} title={title} pr={pr} hidden={hidden} /> : null
}

const CHECK_WORDS: Record<CheckState, string> = {
  pending: 'Waiting',
  queued: 'Queued',
  running: 'Running',
  passed: 'Passed',
  failed: 'Failed',
  expired: 'Expired',
}

const STAGE_WORDS: Record<StageState, string> = {
  pending: 'Not started',
  waiting: 'Waiting',
  running: 'Running',
  passed: 'Passed',
  failed: 'Failed',
  skipped: 'Skipped',
  canceled: 'Canceled',
}

const PILL = 'azx-status-pill bolt-pill flex-row flex-center flex-noshrink standard compact'

function RowStatus({ title, pr, hidden }: { title: HTMLElement; pr: PullRequest; hidden: readonly StatusKey[] }) {
  const { data: checks } = useChecks(pr)
  const building = checks?.filter(isBuilding) ?? []
  const runs = useRuns(pr.repoRef, building.map((check) => check.buildId!))
  const [button, setButton] = useState<HTMLButtonElement | null>(null)
  const [expanded, setExpanded] = useState(false)
  if (!checks) return null
  const summary = summarize(pr, checks, runs)
  if (hidden.includes(summary.key)) return null
  return (
    <>
      <Slot anchor={title} place="afterOurs" className="azx-pr-status">
        <button
          ref={setButton}
          type="button"
          className={PILL}
          aria-haspopup="dialog"
          aria-expanded={expanded}
          aria-label={`Status: ${summary.text}`}
        >
          <span className="bolt-pill-content">
            <ToneIcon tone={summary.tone} />
            {summary.text}
          </span>
        </button>
      </Slot>
      {button && (
        <HoverCard area={button} source={button} role="dialog" label={`Status of pull request ${pr.id}`} className="azx-status-card" onOpenChange={setExpanded}>
          {checks.length === 0 && <p className="azx-status-note">No branch policies apply to it</p>}
          <ol className="azx-status-steps">
            {byKind(checks).map((check, index) => {
              const stages = isBuilding(check) ? (runs.get(check.buildId!)?.stages ?? []) : []
              return (
                <li key={index}>
                  <div className="azx-status-step">
                    <ToneIcon tone={CHECK_TONE[check.state]} />
                    {check.buildId === null ? (
                      <span className="azx-status-name">{check.name}</span>
                    ) : (
                      <a className="azx-status-name bolt-link" href={buildUrl(pr.repoRef, check.buildId)}>
                        {check.name}
                      </a>
                    )}
                    <span className="azx-status-state">{check.required ? CHECK_WORDS[check.state] : `Optional · ${CHECK_WORDS[check.state]}`}</span>
                  </div>
                  {stages.length > 0 && (
                    <ol className="azx-status-stages">
                      {stages.map((stage, at) => (
                        <li key={at} className="azx-status-step">
                          <ToneIcon tone={STAGE_TONE[stage.state]} />
                          <span className="azx-status-name">{stage.name}</span>
                          <span className="azx-status-state">{STAGE_WORDS[stage.state]}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </li>
              )
            })}
          </ol>
          {pr.autoComplete && <p className="azx-status-note">Auto-complete is set. It completes once every required step passes.</p>}
        </HoverCard>
      )}
    </>
  )
}

const GLYPHS: Record<Tone, ReactNode> = {
  good: <path d="M3.5 8.5l3 3 6-6.5" />,
  bad: <path d="M4.5 4.5l7 7m0-7l-7 7" />,
  running: (
    <>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M8 2.5a5.5 5.5 0 0 1 0 11z" fill="currentColor" />
    </>
  ),
  pending: (
    <>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M8 5v3.5l2 1.5" />
    </>
  ),
  neutral: <circle cx="8" cy="8" r="5.5" />,
}

const ToneIcon = ({ tone }: { tone: Tone }) => (
  <svg
    className="azx-tone-icon"
    data-tone={tone}
    width="12"
    height="12"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {GLYPHS[tone]}
  </svg>
)
