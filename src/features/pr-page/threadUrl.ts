import { prUrl } from '@/app/route'
import type { PullRequest, Thread } from '@/domain/model'

/** The link that "Copy link" on a comment gives. */
export const threadUrl = (pr: PullRequest, thread: Thread) => `${prUrl(pr.repoRef, pr.id)}?discussionId=${thread.id}`
