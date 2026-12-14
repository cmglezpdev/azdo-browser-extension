import { Slot, useAnchors } from '@/app/dom'
import { prUrl } from '@/app/route'
import { useStack, type RepoStack } from '@/azdo/queries'
import type { RepoRef } from '@/domain/model'
import { mergeOrder } from '@/domain/stack'

/** The open PRs that this one is tied to, in the order to merge them. */
export function StackBar({ repoRef, prId }: { repoRef: RepoRef; prId: number }) {
  const [header] = useAnchors('.repos-pr-header')
  const repoStack = useStack(repoRef)
  if (!header || !repoStack) return null
  const order = mergeOrder(repoStack.stack, prId).filter((id) => repoStack.prs.has(id))
  if (order.length < 2) return null
  return (
    <Slot anchor={header} place="after" className="azx-stack">
      <nav aria-label="Merge order">
        <span className="secondary-text">Merge in this order</span>
        <ol>
          {order.map((id, index) => (
            <li key={id} aria-current={id === prId ? 'step' : undefined}>
              <span className="azx-step" aria-hidden="true">
                {index + 1}
              </span>
              {id === prId ? (
                <span className="font-weight-semibold">!{id} This PR</span>
              ) : (
                <>
                  <a className="bolt-link azx-stack-title" href={prUrl(repoRef, id)} title={repoStack.prs.get(id)!.title}>
                    !{id} {repoStack.prs.get(id)!.title}
                  </a>
                  <Ties repoStack={repoStack} prId={prId} otherId={id} />
                </>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </Slot>
  )
}

function Ties({ repoStack, prId, otherId }: { repoStack: RepoStack; prId: number; otherId: number }) {
  const tieOf = (from: number, to: number) => repoStack.stack.dependencies.get(from)?.find((dependency) => dependency.prId === to)
  const below = tieOf(prId, otherId)
  if (below) {
    const missing = `${below.behind} ${below.behind === 1 ? 'commit' : 'commits'}`
    return (
      <>
        <span className="secondary-text">{below.via === 'target' ? 'this PR targets its branch' : 'its commits are in this PR'}</span>
        {below.behind > 0 && (
          <span className="azx-behind" title={`!${otherId} has ${missing} that this PR does not have yet`}>
            {missing} behind
          </span>
        )}
      </>
    )
  }
  const above = tieOf(otherId, prId)
  if (!above) return null
  return <span className="secondary-text">{above.via === 'target' ? "it targets this PR's branch" : "this PR's commits are in it"}</span>
}
