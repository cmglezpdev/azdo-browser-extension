import type { PullRequest, RequiredChecks } from './model'

export interface Fact {
  text: string
  tone: 'good' | 'pending' | 'bad' | 'neutral'
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** What stands between a PR and its merge, worst first. `checks` is undefined while they load. */
export function readiness(pr: PullRequest, checks: RequiredChecks | undefined): Fact[] {
  const facts: Fact[] = []
  if (pr.isDraft) facts.push({ text: 'Draft', tone: 'pending' })
  if (pr.hasConflicts) facts.push({ text: 'Merge conflicts', tone: 'bad' })
  const { approved, waiting, rejected } = pr.votes
  if (rejected > 0) facts.push({ text: 'Rejected', tone: 'bad' })
  else if (waiting > 0) facts.push({ text: 'Waiting for author', tone: 'pending' })
  else if (approved > 0) facts.push({ text: plural(approved, 'approval', 'approvals'), tone: 'good' })
  else facts.push({ text: 'No approvals yet', tone: 'neutral' })
  if (checks) {
    const total = checks.passed + checks.failed + checks.running
    if (checks.failed > 0) facts.push({ text: `${checks.failed} of ${total} required checks failed`, tone: 'bad' })
    else if (checks.running > 0) facts.push({ text: `${plural(checks.running, 'required check', 'required checks')} running`, tone: 'pending' })
    else if (total > 0) facts.push({ text: 'Required checks passed', tone: 'good' })
  }
  return facts
}
