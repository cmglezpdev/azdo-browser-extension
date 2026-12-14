import { branchName, type PullRequest, type Thread } from './model'
import { isOpen, isReviewBotSummary } from './threads'

export type PromptKind = 'failing-build' | 'all-comments' | 'one-comment'

/** `template` holds `{{name}}` placeholders. `PROMPT_VARIABLES` lists the ones each kind can use. */
export interface PromptPreset {
  id: string
  label: string
  kind: PromptKind
  template: string
}

export const PROMPT_VARIABLES: Record<PromptKind, string[]> = {
  'failing-build': ['prUrl', 'title', 'sourceBranch', 'targetBranch', 'failures'],
  'all-comments': ['prUrl', 'title', 'sourceBranch', 'targetBranch', 'comments'],
  'one-comment': ['prUrl', 'title', 'sourceBranch', 'targetBranch', 'comment'],
}

export const DEFAULT_PROMPTS: PromptPreset[] = [
  {
    id: 'fix-build',
    label: 'Fix the failing build',
    kind: 'failing-build',
    template: `The build for this pull request is failing. Find the root cause and fix it on the source branch.

Pull request: {{title}}
{{prUrl}}
Branch: {{sourceBranch}} into {{targetBranch}}

Failures:
{{failures}}

Reproduce the failure locally first. Fix the cause, do not silence the check. Then run the same build or tests again and show that they pass.`,
  },
  {
    id: 'resolve-comments',
    label: 'Resolve the active comments',
    kind: 'all-comments',
    template: `Resolve the active review comments on this pull request.

Pull request: {{title}}
{{prUrl}}
Branch: {{sourceBranch}} into {{targetBranch}}

Comments:
{{comments}}

Judge each comment on its merits against the current code. If it is right, fix it. If it is wrong, say why and leave the code alone. Finish with one line per comment: what you changed, or why you did not.`,
  },
  {
    id: 'resolve-comment',
    label: 'Resolve this comment',
    kind: 'one-comment',
    template: `Resolve this review comment.

Pull request: {{title}}
{{prUrl}}
Branch: {{sourceBranch}} into {{targetBranch}}

{{comment}}

Check the comment against the current code first. If it is right, fix it with the smallest change. If it is wrong, explain why and change nothing.`,
  },
]

export const fillTemplate = (template: string, values: Record<string, string>) =>
  template.replace(/\{\{(\w+)\}\}/g, (placeholder, name: string) => values[name] ?? placeholder)

export const pullRequestValues = (pr: PullRequest, prUrl: string) => ({
  prUrl,
  title: pr.title,
  sourceBranch: branchName(pr.sourceRef),
  targetBranch: branchName(pr.targetRef),
})

/** Open threads someone else started, without the "I reviewed this" comments of bots. */
export const threadsToResolve = (threads: Thread[], meId: string | null, bots: string[]) =>
  threads.filter((thread) => isOpen(thread) && thread.comments[0].author.id !== meId && !isReviewBotSummary(thread, bots))

const CODE = '```[\\s\\S]*?```|`[^`\\n]+`'
const HTML_COMMENT = '<!--[\\s\\S]*?-->'
const FIX_LABEL = '(?:fix|open|view) (?:(?:it|this|all) )?(?:in|with) (?:cursor|web|claude|codex|copilot)[^\\]<]*'
const FIX_LINK = [
  `\\[!\\[${FIX_LABEL}\\]\\([^)]*\\)\\]\\([^)]*\\)`,
  `\\[\\W*${FIX_LABEL}\\]\\([^)]*\\)`,
  `<a\\b[^>]*>(?:(?!</a>)[\\s\\S])*?${FIX_LABEL}(?:(?!</a>)[\\s\\S])*</a>`,
].join('|')
const REVIEWED_BY = '^(?:<\\w+>)*[^\\w\\n]*Reviewed by [^\\n]*\\b(?:bugbot|bot|copilot|claude|codex)\\b[^\\n]*$'
const NOISE = new RegExp(`(${CODE})|${HTML_COMMENT}|${FIX_LINK}|${REVIEWED_BY}`, 'gim')
const EMPTY_LINE = new RegExp(`(${CODE})|^(?:\\s|&nbsp;|[·・•|]|</?(?:p|sup|sub|div)>)+$`, 'gm')

const keepCode = (_match: string, code?: string) => code ?? ''

/** The comment without what only its page needs: HTML comments and the links a bot adds at the end. */
export const cleanComment = (text: string) =>
  text
    .replace(NOISE, keepCode)
    .replace(EMPTY_LINE, keepCode)
    .replace(/\n{3,}/g, '\n\n')
    .trim()

export function describeThread(thread: Thread, url: string): string {
  const [first, ...replies] = thread.comments
  const line = thread.file?.line ? `, line ${thread.file.line}` : ''
  return [
    [...(thread.file ? [`File: ${thread.file.path}${line}`] : []), `Author: ${first.author.name}`, `Link: ${url}`].join('\n'),
    cleanComment(first.text),
    ...replies.map((reply) => `Reply from ${reply.author.name}:\n${cleanComment(reply.text)}`),
  ].join('\n\n')
}

export const describeThreads = (threads: Thread[], urlOf: (thread: Thread) => string) =>
  threads.map((thread, index) => `### Comment ${index + 1}\n${describeThread(thread, urlOf(thread))}`).join('\n\n')

export const describeFailures = (failures: { name: string; url: string; details: string[] }[]) =>
  failures
    .map(({ name, url, details }) =>
      [`### ${name}`, url, '', ...(details.length > 0 ? ['```', ...details, '```'] : ['The build gave no error message.'])].join('\n'),
    )
    .join('\n\n')
