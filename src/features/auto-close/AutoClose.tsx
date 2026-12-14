import type { Settings } from '@/app/settings'
import type { RepoRef } from '@/domain/model'

/** `prId` is null on the PR list, where this covers every active PR the user created. */
export function AutoClose(_props: { repoRef: RepoRef; prId: number | null; settings: Settings }) {
  return null
}
