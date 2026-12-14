import { useRef, useState } from 'react'
import { Slot, useAnchors } from '@/app/dom'
import type { Settings } from '@/app/settings'
import { useMe } from '@/azdo/queries'
import { branchName, type PullRequest } from '@/domain/model'
import { ChangeTarget } from './ChangeTarget'
import { CopyButton, IconButton } from './buttons'
import { Popover } from './Floating'

/** Copy and change buttons next to the target branch in the header. */
export function TargetBranch({ pr, settings }: { pr: PullRequest; settings: Settings }) {
  const links = useAnchors<HTMLAnchorElement>('.pr-header-branches a[href*="version=GB"]')
  const target = branchName(pr.targetRef)
  const link = links.findLast((candidate) => new URL(candidate.href).searchParams.get('version') === `GB${target}`)
  const me = useMe(pr.repoRef.orgUrl, settings.changeTarget).data
  const canChange = settings.changeTarget && me && pr.status === 'active'
  if (!link || !(settings.copyTarget || canChange)) return null
  return (
    <Slot anchor={link} place="after" className="azx-target">
      {settings.copyTarget && <CopyButton label="Copy target branch" text={target} />}
      {canChange && <ChangeButton pr={pr} />}
    </Slot>
  )
}

function ChangeButton({ pr }: { pr: PullRequest }) {
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <div ref={ref} className="bolt-clipboard-button">
      <IconButton icon="Edit" label="Change target branch" expanded={open} onClick={() => setOpen(!open)} />
      {open && (
        <Popover anchor={ref.current!} label="Change target branch" className="azx-change-target" onClose={() => setOpen(false)}>
          <ChangeTarget pr={pr} />
        </Popover>
      )}
    </div>
  )
}
