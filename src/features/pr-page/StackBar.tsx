import { Fragment } from 'react'
import { Slot, useAnchors } from '@/app/dom'
import { prUrl } from '@/app/route'
import { useRequiredChecks, useStack } from '@/azdo/queries'
import type { PullRequest, RepoRef, RequiredChecks } from '@/domain/model'
import { readiness } from '@/domain/readiness'
import { around } from '@/domain/stack'

/** The open PRs to merge before this one, with how far each is from its merge, and the PRs that build on this one. */
export function StackBar({ repoRef, prId }: { repoRef: RepoRef; prId: number }) {
  const [header] = useAnchors('.repos-pr-header')
  const repoStack = useStack(repoRef)
  const { before, after } = repoStack ? around(repoStack.stack, prId) : { before: [], after: [] }
  const open = (ids: number[]) => ids.flatMap((id) => repoStack?.prs.get(id) ?? [])
  const blockers = open(before)
  const builtOn = open(after)
  const checks = useRequiredChecks(blockers)
  if (!header || (blockers.length === 0 && builtOn.length === 0)) return null
  return (
    <Slot anchor={header} place="after" className="azx-stack">
      <section aria-label="Merge order">
        {blockers.length === 1 && (
          <div className="azx-callout azx-callout-wait">
            <span aria-hidden="true" className="fabric-icon ms-Icon--Clock" />
            <div>
              <div>
                Merge <PrLink pr={blockers[0]!} /> first
              </div>
              <Status pr={blockers[0]!} checks={checks[0]} />
            </div>
          </div>
        )}
        {blockers.length > 1 && (
          <div className="azx-callout azx-callout-wait">
            <span aria-hidden="true" className="fabric-icon ms-Icon--Clock" />
            <div>
              <div>Merge these first, in this order</div>
              <ol>
                {blockers.map((pr, index) => (
                  <li key={pr.id}>
                    <PrLink pr={pr} />
                    <Status pr={pr} checks={checks[index]} />
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
        {builtOn.length > 0 && (
          <div className="azx-callout azx-callout-info">
            <span aria-hidden="true" className="fabric-icon ms-Icon--Info" />
            <div>
              {builtOn.map((pr, index) => (
                <Fragment key={pr.id}>
                  {index > 0 && (index === builtOn.length - 1 ? ' and ' : ', ')}
                  <PrLink pr={pr} />
                </Fragment>
              ))}{' '}
              <span className="secondary-text">{builtOn.length === 1 ? 'builds' : 'build'} on this PR. Merge this one first.</span>
            </div>
          </div>
        )}
      </section>
    </Slot>
  )
}

const PrLink = ({ pr }: { pr: PullRequest }) => (
  <a className="bolt-link azx-stack-title" href={prUrl(pr.repoRef, pr.id)} title={pr.title}>
    !{pr.id} {pr.title}
  </a>
)

function Status({ pr, checks }: { pr: PullRequest; checks: RequiredChecks | undefined }) {
  return (
    <div className="azx-stack-status body-s">
      <span className="secondary-text">{pr.author.name}</span>
      {readiness(pr, checks).map(({ text, tone }) => (
        <span key={text} className={`azx-fact azx-fact-${tone}`}>
          {text}
        </span>
      ))}
    </div>
  )
}
