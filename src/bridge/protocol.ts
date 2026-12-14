/**
 * The content script cannot see the page's JavaScript, only its DOM. A small script in the page's own
 * world reads what the DOM lacks and writes it there as attributes. Requests go the other way as DOM
 * events whose `detail` is a JSON string, because objects do not cross between the two worlds.
 */
export const ATTR = {
  /** On a row of the changed-files tree and on a file card: the repo path of its file or folder. */
  path: 'data-azx-path',
  isFolder: 'data-azx-folder',
  /** On a tree row that shows a comment. Its path is the file above it. */
  isComment: 'data-azx-comment',
  /** On the changed-files tree: a JSON list of the files in it, with those it has not drawn yet. */
  files: 'data-azx-files',
  /** On a diff editor: the commit shown on its right side. On a file view: the commit it shows. */
  commit: 'data-azx-commit',
} as const

export const TREE = '.repos-changes-explorer-tree'
export const TREE_ROW = `${TREE} tr[role=row]`
/** A changed file in the view that stacks every diff. */
export const FILE_CARD = '.repos-summary-header'
export const DIFF_EDITOR = '.vss-base-editor:has(> .monaco-diff-editor)'
/** Our own read-only editor for a file the PR did not change. Carries ATTR.path and ATTR.commit. */
export const FILE_VIEW = '.azx-file-view'

export interface Requests {
  /** Sent to a diff editor. Replaces the marked lines on its right side. */
  'azx:mark-lines': { className: string; lines: number[] }
  /** Sent to the changed-files tree. Makes it draw every row, because it leaves gaps when some are hidden. */
  'azx:draw-all-rows': null
  /** Sent to an empty element. Shows a read-only editor in it, or replaces the one it has. */
  'azx:show-file': { path: string; text: string }
  /** Sent to an element that shows a file. Frees the editor. */
  'azx:close-file': null
}

export const send = <K extends keyof Requests>(target: Element, type: K, detail: Requests[K]) =>
  target.dispatchEvent(new CustomEvent(type, { detail: JSON.stringify(detail), bubbles: true }))
