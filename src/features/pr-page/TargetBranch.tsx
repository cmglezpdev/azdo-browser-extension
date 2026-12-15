import { Slot, useAnchors } from '@/app/dom'
import { branchName, type PullRequest } from '@/domain/model'
import { CopyButton } from './buttons'

/** A copy button next to the target branch in the header. */
export function TargetBranch({ pr }: { pr: PullRequest }) {
  const links = useAnchors<HTMLAnchorElement>('.pr-header-branches a[href*="version=GB"]')
  const target = branchName(pr.targetRef)
  const link = links.findLast((candidate) => new URL(candidate.href).searchParams.get('version') === `GB${target}`)
  if (!link) return null
  return (
    <Slot anchor={link} place="after" className="azx-target">
      <CopyButton label="Copy target branch" text={target} />
    </Slot>
  )
}
