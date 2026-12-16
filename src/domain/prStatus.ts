import type { PullRequest, RequiredChecks } from './model'

/** In the order that a PR passes them. */
export const CHECK_KINDS = ['workItems', 'reviewers', 'comments', 'build', 'status', 'other'] as const
export type CheckKind = (typeof CHECK_KINDS)[number]

export type CheckState = 'pending' | 'queued' | 'running' | 'passed' | 'failed' | 'expired'

/** A branch policy as it applies to one PR. */
export interface Check {
  kind: CheckKind
  name: string
  required: boolean
  state: CheckState
  buildId: number | null
}

/** `waiting` is a stage that started but runs nothing yet, for an agent or an approval. */
export type StageState = 'pending' | 'waiting' | 'running' | 'passed' | 'failed' | 'skipped' | 'canceled'

/** The steps of a build in order: its stages, jobs or tasks, whichever it has more than one of. None while it is queued. */
export interface Run {
  stages: { name: string; state: StageState }[]
}

export type Tone = 'good' | 'pending' | 'running' | 'bad' | 'neutral'

export interface Summary {
  tone: Tone
  text: string
}

export const CHECK_TONE: Record<CheckState, Tone> = {
  pending: 'pending',
  queued: 'running',
  running: 'running',
  passed: 'good',
  failed: 'bad',
  expired: 'bad',
}

export const STAGE_TONE: Record<StageState, Tone> = {
  pending: 'neutral',
  waiting: 'pending',
  running: 'running',
  passed: 'good',
  failed: 'bad',
  skipped: 'neutral',
  canceled: 'neutral',
}

export const byKind = (checks: readonly Check[]): Check[] =>
  checks.toSorted((a, b) => CHECK_KINDS.indexOf(a.kind) - CHECK_KINDS.indexOf(b.kind))

/** A build that is queued or runs, so it has stages to read. */
export const isBuilding = (check: Check) => check.buildId !== null && (check.state === 'queued' || check.state === 'running')

/** A build check that can change while nobody acts, because a build is about to start or runs. */
export const awaitsBuild = (check: Check) => check.kind === 'build' && (check.state === 'pending' || isBuilding(check))

const DONE: StageState[] = ['passed', 'failed', 'skipped', 'canceled']

export const isFinished = (run: Run) => run.stages.length > 0 && run.stages.every(({ state }) => DONE.includes(state))

export function requiredCounts(checks: readonly Check[]): RequiredChecks {
  const required = checks.filter((check) => check.required)
  const count = (state: CheckState) => required.filter((check) => check.state === state).length
  const [passed, failed] = [count('passed'), count('failed')]
  return { passed, failed, running: required.length - passed - failed }
}

/** Short, because the pill shares the title's line. The card has the full name. */
const FAILED: Record<CheckKind, (check: Check) => string> = {
  workItems: () => 'No work item',
  reviewers: () => 'Changes requested',
  comments: () => 'Open comments',
  build: () => 'Build failed',
  status: ({ name }) => `${name} failed`,
  other: ({ name }) => name,
}

function buildSummary(check: Check, run: Run | undefined): Summary {
  if (check.state === 'pending') return { tone: 'pending', text: 'Needs a build' }
  if (!run || run.stages.length === 0) return { tone: 'running', text: check.state === 'queued' ? 'Build queued' : `${check.name} running` }
  const stage = run.stages.find(({ state }) => state === 'running' || state === 'waiting' || state === 'pending')
  if (!stage) return { tone: 'running', text: `${check.name} running` }
  return { tone: 'running', text: stage.state === 'running' ? `${check.name} · ${stage.name}` : 'Waiting for an agent' }
}

const WAITING: Record<CheckKind, (check: Check, run: Run | undefined) => Summary> = {
  workItems: () => ({ tone: 'pending', text: 'Needs a work item' }),
  reviewers: () => ({ tone: 'pending', text: 'Needs approval' }),
  comments: () => ({ tone: 'pending', text: 'Open comments' }),
  build: buildSummary,
  status: (check) => ({ tone: 'pending', text: `Waiting for ${check.name}` }),
  other: (check) => ({ tone: 'pending', text: check.name }),
}

type Rule = (required: Check[], runs: ReadonlyMap<number, Run>) => Summary | null

/** Worst first. The first rule that says something is the summary. */
const RULES: Rule[] = [
  (required) => {
    const failed = required.filter((check) => check.state === 'failed')
    if (failed.length === 0) return null
    return { tone: 'bad', text: failed.length === 1 ? FAILED[failed[0]!.kind](failed[0]!) : `${failed.length} checks failed` }
  },
  (required) => (required.some((check) => check.state === 'expired') ? { tone: 'bad', text: 'Build expired' } : null),
  (required, runs) => {
    const next = required.find((check) => check.state !== 'passed')
    return next ? WAITING[next.kind](next, next.buildId === null ? undefined : runs.get(next.buildId)) : null
  },
]

/** The one step that a PR waits on. `runs` holds the builds that are read, by build id. */
export function summarize(pr: PullRequest, checks: readonly Check[], runs: ReadonlyMap<number, Run>): Summary {
  const required = byKind(checks).filter((check) => check.required)
  for (const rule of RULES) {
    const summary = rule(required, runs)
    if (summary) return summary
  }
  return { tone: 'good', text: pr.autoComplete ? 'Auto-completing' : 'Ready to merge' }
}
