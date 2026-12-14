import { closeFile, showFile } from './fileView'
import { ATTR, DIFF_EDITOR, FILE_CARD, TREE, TREE_ROW, type Requests } from './protocol'

/* Runs in the page's world. Keep it small: everything that can live in the content script should. */

interface Fiber {
  return: Fiber | null
  stateNode: unknown
  memoizedProps: Record<string, unknown> | null
}

function* fibers(element: Element): Generator<Fiber> {
  const key = Object.keys(element).find((name) => name.startsWith('__reactFiber$'))
  let fiber = key ? ((element as unknown as Record<string, Fiber>)[key] ?? null) : null
  for (let depth = 0; fiber && depth < 30; depth++, fiber = fiber.return) yield fiber
}

function describeTreeRow(row: Element) {
  for (const { memoizedProps } of fibers(row)) {
    const data = memoizedProps?.data as { path?: string; isFolder?: boolean; thread?: unknown } | undefined
    if (typeof data?.path !== 'string') continue
    setAttribute(row, ATTR.path, data.path)
    setAttribute(row, ATTR.isFolder, String(Boolean(data.isFolder)))
    setAttribute(row, ATTR.isComment, String(Boolean(data.thread)))
    return
  }
}

function describeFileCard(card: Element) {
  for (const { memoizedProps } of fibers(card)) {
    const change = memoizedProps?.change as { path?: string } | undefined
    if (typeof change?.path === 'string') return setAttribute(card, ATTR.path, change.path)
  }
}

interface Changes {
  changesByPath: Record<string, { path: string; isFolder: boolean }>
}

const listed = new WeakMap<Element, Changes>()

function describeTree(tree: Element) {
  for (const { stateNode } of fibers(tree)) {
    const changes = (stateNode as { props?: { changes?: Partial<Changes> } } | null)?.props?.changes
    if (!changes?.changesByPath) continue
    if (listed.get(tree) === changes) return
    listed.set(tree, changes as Changes)
    const files = Object.values(changes.changesByPath).filter((change) => !change.isFolder)
    return setAttribute(tree, ATTR.files, JSON.stringify(files.map((file) => file.path)))
  }
}

interface ListComponent {
  state: { virtualize?: boolean; rowCount: number }
  setState(change: { virtualize: boolean; firstMaterialized: number; lastMaterialized: number }): void
}

function drawAllRows(tree: HTMLElement) {
  for (const { stateNode } of fibers(tree)) {
    const list = stateNode as ListComponent | null
    if (typeof list?.state?.virtualize !== 'boolean') continue
    if (list.state.virtualize) list.setState({ virtualize: false, firstMaterialized: 0, lastMaterialized: list.state.rowCount - 1 })
    return
  }
}

interface DiffEditorComponent {
  editor: { getModifiedEditor(): { deltaDecorations(old: string[], next: unknown[]): string[] } }
}

function findDiffEditor(element: Element): { component: DiffEditorComponent; props: Record<string, unknown> } | null {
  const child = element.querySelector('.monaco-diff-editor')
  if (!child) return null
  for (const { stateNode, memoizedProps } of fibers(element)) {
    const component = stateNode as DiffEditorComponent | null
    if (component?.editor && memoizedProps) return { component, props: memoizedProps }
  }
  return null
}

function describeDiffEditor(element: Element) {
  const content = findDiffEditor(element)?.props.modifiedContent as { contentUri?: string } | undefined
  const commit = /\/GC([0-9a-f]{40})\//.exec(content?.contentUri ?? '')?.[1]
  if (commit) setAttribute(element, ATTR.commit, commit)
  else element.removeAttribute(ATTR.commit)
}

const setAttribute = (element: Element, name: string, value: string) =>
  element.getAttribute(name) === value || element.setAttribute(name, value)

function describePage() {
  document.querySelectorAll(TREE).forEach(describeTree)
  document.querySelectorAll(TREE_ROW).forEach(describeTreeRow)
  document.querySelectorAll(FILE_CARD).forEach(describeFileCard)
  document.querySelectorAll(DIFF_EDITOR).forEach(describeDiffEditor)
}

function on<K extends keyof Requests>(type: K, handle: (target: HTMLElement, detail: Requests[K]) => void) {
  document.addEventListener(type, (event) =>
    handle(event.target as HTMLElement, JSON.parse((event as CustomEvent<string>).detail) as Requests[K]),
  )
}

const marks = new WeakMap<object, string[]>()

function markLines(target: HTMLElement, { className, lines }: Requests['azx:mark-lines']) {
  const editor = findDiffEditor(target)?.component.editor.getModifiedEditor()
  if (!editor) return
  const decorations = lines.map((line) => ({
    range: { startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 1 },
    options: { isWholeLine: true, linesDecorationsClassName: className },
  }))
  marks.set(editor, editor.deltaDecorations(marks.get(editor) ?? [], decorations))
}

export function startPageBridge() {
  on('azx:mark-lines', markLines)
  on('azx:draw-all-rows', drawAllRows)
  on('azx:show-file', showFile)
  on('azx:close-file', closeFile)
  let scheduled = false
  new MutationObserver(() => {
    if (scheduled) return
    scheduled = true
    requestAnimationFrame(() => {
      scheduled = false
      describePage()
    })
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-rowindex', 'data-uri'] })
  describePage()
}
