import { useEffect, useMemo } from 'react'
import { onDomChange, useDomValue } from '@/app/dom'
import { ATTR, DIFF_CARD, send, TREE, TREE_ROW } from '@/bridge/protocol'
import { foldersAbove } from '@/domain/fileTree'

const HIDDEN = 'data-azx-hidden'
const TAG = 'data-azx-tag'
const TAG_KIND = 'data-azx-tag-kind'

export interface FileTag {
  text: string
  kind: 'theirs' | 'mixed'
}

export interface TreeRules {
  isHidden: (path: string) => boolean
  tagOf: (path: string) => FileTag | null
}

const readFiles = () => document.querySelector(TREE)?.getAttribute(ATTR.files) ?? '[]'

/** The files in the native tree now. The native filter and the update picker change them. */
export function useNativeFiles(): string[] {
  const json = useDomValue(readFiles)
  return useMemo(() => JSON.parse(json) as string[], [json])
}

/** Hides and tags rows of the native tree and file cards. React owns those nodes, so this only sets attributes. */
export function useTreeRules(files: string[], { isHidden, tagOf }: TreeRules) {
  useEffect(() => {
    const visible = files.filter((path) => !isHidden(path))
    const visibleFolders = new Set(visible.flatMap(foldersAbove))
    const hidesSome = visible.length < files.length
    const drawn = new WeakSet<Element>()
    const apply = () => {
      const tree = document.querySelector(TREE)
      if (hidesSome && tree && !drawn.has(tree)) {
        drawn.add(tree)
        send(tree, 'azx:draw-all-rows', null)
      }
      for (const row of document.querySelectorAll(TREE_ROW)) {
        const path = row.getAttribute(ATTR.path)
        if (path === null) continue
        const isFolder = row.getAttribute(ATTR.isFolder) === 'true'
        row.toggleAttribute(HIDDEN, isFolder ? hidesSome && !visibleFolders.has(path) : isHidden(path))
        setTag(row, isFolder || row.getAttribute(ATTR.isComment) === 'true' ? null : tagOf(path))
      }
      for (const card of document.querySelectorAll(DIFF_CARD)) {
        const path = card.getAttribute(ATTR.path)
        card.toggleAttribute(HIDDEN, path !== null && isHidden(path))
      }
    }
    apply()
    const stop = onDomChange(apply)
    document.addEventListener('keydown', skipHiddenRows, true)
    return () => {
      stop()
      document.removeEventListener('keydown', skipHiddenRows, true)
      document.querySelectorAll(`[${HIDDEN}]`).forEach((element) => element.removeAttribute(HIDDEN))
      document.querySelectorAll(TREE_ROW).forEach((row) => setTag(row, null))
    }
  }, [files, isHidden, tagOf])
}

/** CSS draws the tag from these attributes, right after the file name. */
function setTag(row: Element, tag: FileTag | null) {
  const label = row.querySelector('.bolt-tree-cell .text-ellipsis')?.parentElement
  if (!label || (label.getAttribute(TAG) === (tag?.text ?? null) && label.getAttribute(TAG_KIND) === (tag?.kind ?? null))) return
  if (tag) {
    label.setAttribute(TAG, tag.text)
    label.setAttribute(TAG_KIND, tag.kind)
  } else {
    label.removeAttribute(TAG)
    label.removeAttribute(TAG_KIND)
  }
}

/** The native tree moves focus one row at a time and gets stuck before a hidden one. */
function skipHiddenRows(event: KeyboardEvent) {
  const step = { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' } as const
  const direction = step[event.key as keyof typeof step]
  const row = event.target as Element
  if (!direction || !row.matches(TREE_ROW) || !row[direction]?.hasAttribute(HIDDEN)) return
  event.preventDefault()
  event.stopPropagation()
  let next: Element | null = row[direction]
  while (next?.hasAttribute(HIDDEN)) next = next[direction]
  if (next?.matches(TREE_ROW)) (next as HTMLElement).focus()
}

const ROW_CONTROLS = '[role=checkbox], button, .bolt-tree-expand-button'

/** Calls back when the user picks a file or folder in the native tree, even the one already selected. */
export function useNativePick(pane: Element | undefined, onPick: () => void) {
  useEffect(() => {
    if (!pane) return
    const pick = (event: Event) => {
      const target = event.target as Element
      if (event instanceof KeyboardEvent && event.key !== 'Enter') return
      if (target.closest(ROW_CONTROLS)) return
      if (target.closest(`${TREE_ROW}, .repos-changes-explorer-tree-root-content`)) onPick()
    }
    pane.addEventListener('click', pick)
    pane.addEventListener('keydown', pick)
    return () => {
      pane.removeEventListener('click', pick)
      pane.removeEventListener('keydown', pick)
    }
  }, [pane, onPick])
}

const DRAW_FRAMES = 20

/** Opens the native diff of a changed file. A click on its row keeps the page. The URL reloads it, so it comes last. */
export async function openDiff(path: string, url: string) {
  if (clickRow(path)) return
  const tree = document.querySelector(TREE)
  if (tree) {
    send(tree, 'azx:draw-all-rows', null)
    for (let frame = 0; frame < DRAW_FRAMES; frame++) {
      await new Promise(requestAnimationFrame)
      if (clickRow(path)) return
    }
  }
  location.assign(url)
}

function clickRow(path: string): boolean {
  const row = document.querySelector<HTMLElement>(`${TREE_ROW}[${ATTR.path}="${CSS.escape(path)}"][${ATTR.isFolder}=false]`)
  row?.click()
  return row !== null
}
