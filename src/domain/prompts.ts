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
