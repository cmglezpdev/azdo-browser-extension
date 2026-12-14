import { useState } from 'react'
import { Slot } from '@/app/dom'
import { prUrl } from '@/app/route'
import type { RepoStack } from '@/azdo/queries'
import type { RepoRef } from '@/domain/model'
import type { Dependency } from '@/domain/stack'
import { directDependencies } from './directDependencies'
import { HoverCard } from './HoverCard'
import { useRowPrId } from './row'

export function StackPills({ title, repoRef, repoStack }: { title: HTMLElement; repoRef: RepoRef; repoStack: RepoStack }) {
  const prId = useRowPrId(title)
  const dependencies = prId === null ? [] : directDependencies(repoStack.stack, prId)
  if (dependencies.length === 0) return null
  return (
    <Slot anchor={title} place="after" className="azx-stack-pills">
      {dependencies.map((dependency) => (
        <StackPill
          key={dependency.prId}
          dependency={dependency}
          href={prUrl(repoRef, dependency.prId)}
          title={repoStack.prs.get(dependency.prId)?.title ?? ''}
        />
      ))}
    </Slot>
  )
}

function StackPill({ dependency: { prId, behind }, href, title }: { dependency: Dependency; href: string; title: string }) {
  const [link, setLink] = useState<HTMLElement | null>(null)
  const status = behind > 0 ? `${behind} ${behind === 1 ? 'commit' : 'commits'} behind it` : null
  return (
    <>
      <a
        ref={setLink}
        href={href}
        className="azx-stack-pill bolt-pill flex-row flex-center flex-noshrink standard compact"
        aria-label={[`After !${prId}: ${title}`, status].filter(Boolean).join('. ')}
      >
        <span className="bolt-pill-content">after !{prId}</span>
      </a>
      {link && (
        <HoverCard area={link} source={link} role="tooltip" className="azx-tooltip">
          <div>
            Builds on !{prId} {title}
          </div>
          {status && <div className="azx-tooltip-note">This branch is {status}</div>}
        </HoverCard>
      )}
    </>
  )
}
