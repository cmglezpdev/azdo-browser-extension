import { prUrl } from '@/app/route'
import type { PrState } from '@/azdo/queries'
import type { RepoRef } from '@/domain/model'
import { orgOf } from './list'

/** One line for each organization that the user is signed out of. */
export function SignIns({ prs }: { prs: { repoRef: RepoRef; prId: number; state: PrState }[] }) {
  const byOrg = Map.groupBy(
    prs.filter(({ state }) => state.kind === 'signed-out'),
    ({ repoRef }) => orgOf(repoRef.orgUrl),
  )
  return [...byOrg].map(([org, [first, ...rest]]) => (
    <div key={org} className="azx-waiting-sign-in body-s flex-row flex-center">
      <span className="flex-grow">
        Sign in to {org} to see {rest.length === 0 ? '1 status' : `${rest.length + 1} statuses`}
      </span>
      <a
        className="bolt-button bolt-link-button enabled bolt-focus-treatment flex-noshrink"
        href={prUrl(first!.repoRef, first!.prId)}
        target="_blank"
        rel="noreferrer"
        aria-label={`Sign in to ${org}`}
      >
        Sign in
      </a>
    </div>
  ))
}
