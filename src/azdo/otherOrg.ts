import type { PullRequest, RepoRef } from '@/domain/model'
import { AzdoError, getPullRequest } from './client'

/**
 * A page cannot read another organization, because of CORS. The service worker can, with that organization's
 * own sign-in. This file holds both ends of the message between them.
 */
interface Question {
  type: 'azx:pull-request'
  /** `orgUrl` is `https://<organization>.visualstudio.com`. */
  repoRef: RepoRef
  prId: number
}

/** `status` is null when Azure DevOps did not answer. */
type Answer = { pr: PullRequest } | { status: number | null; message: string }

const ORG_URL = /^https:\/\/[\w-]+\.visualstudio\.com$/i

const isQuestion = (message: unknown): message is Question => {
  const { type, repoRef, prId } = (message ?? {}) as Partial<Question>
  return type === 'azx:pull-request' && ORG_URL.test(repoRef?.orgUrl ?? '') && Number.isInteger(prId)
}

/** For the service worker. */
export function answerOtherOrg() {
  browser.runtime.onMessage.addListener((message: unknown, _, sendResponse: (answer: Answer) => void) => {
    if (!isQuestion(message)) return
    getPullRequest(message.repoRef, message.prId).then(
      (pr) => sendResponse({ pr }),
      (error: Error) => sendResponse({ status: error instanceof AzdoError ? error.status : null, message: error.message }),
    )
    // Keeps the channel open until the answer.
    return true
  })
}

/** For the page. */
export async function getPullRequestFromOtherOrg(repoRef: RepoRef, prId: number): Promise<PullRequest> {
  const answer = await browser.runtime.sendMessage<Question, Answer>({ type: 'azx:pull-request', repoRef, prId })
  if ('pr' in answer) return answer.pr
  throw answer.status === null ? new Error(answer.message) : new AzdoError(answer.status, answer.message)
}
