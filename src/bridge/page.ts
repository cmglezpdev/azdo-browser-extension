import { closeFile, showFile } from './fileView'
import { ATTR, DIFF_EDITOR, TREE_ROW, type Requests } from './protocol'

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
    const data = memoizedProps?.data as { path?: string; isFolder?: boolean } | undefined
    if (typeof data?.path !== 'string') continue
    setAttribute(row, ATTR.path, data.path)
    setAttribute(row, ATTR.isFolder, String(Boolean(data.isFolder)))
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
  document.querySelectorAll(TREE_ROW).forEach(describeTreeRow)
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
