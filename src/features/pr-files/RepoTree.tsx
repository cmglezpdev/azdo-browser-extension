import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createFileSearch, type FileMatch } from '@/domain/fileSearch'
import { buildTree, foldersAbove, visibleRows, type TreeRow } from '@/domain/fileTree'
import { FileIcon } from '@/features/file-icons/FileIcon'
import { Icon } from './Icon'
import { VirtualList } from './VirtualList'

const ROW_HEIGHT = 32
const MAX_RESULTS = 200
const LIST_ID = 'azx-repo-files'
const rowId = (index: number) => `azx-repo-file-${index}`

interface RepoTreeProps {
  files: string[]
  changed: ReadonlySet<string>
  /** The file on screen. */
  current: string | null
  autoFocus: boolean
  materialIcons: boolean
  onOpen: (path: string) => void
  onEscape: () => void
}

export function RepoTree({ files, changed, current, autoFocus, materialIcons, onOpen, onEscape }: RepoTreeProps) {
  const [query, setQuery] = useState('')
  const typed = useDeferredValue(query.trim())
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(current ? foldersAbove(current) : []))
  const [activePath, setActivePath] = useState(current)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!current) return
    setExpanded((open) => new Set([...open, ...foldersAbove(current)]))
    setActivePath(current)
  }, [current])

  useEffect(() => {
    if (autoFocus) input.current?.focus()
  }, [autoFocus])

  const tree = useMemo(() => buildTree(files), [files])
  const search = useMemo(() => createFileSearch(files), [files])
  const changedFolders = useMemo(() => new Set([...changed].flatMap(foldersAbove)), [changed])
  const rows = useMemo(() => visibleRows(tree, expanded), [tree, expanded])
  const results = useMemo(() => (typed ? search(typed, MAX_RESULTS) : null), [search, typed])

  const count = results ? results.matches.length : rows.length
  const pathAt = (index: number) => (results ? results.matches[index]?.path : rows[index]?.node.path)
  const folderAt = (index: number) => (results || !rows[index]?.node.children ? null : rows[index].node.path)
  const active = Math.max(0, results ? results.matches.findIndex((match) => match.path === activePath) : rows.findIndex(({ node }) => node.path === activePath))

  const toggle = (folder: string, open = !expanded.has(folder)) => {
    const next = new Set(expanded)
    if (open) next.add(folder)
    else next.delete(folder)
    setExpanded(next)
  }

  const activate = (index: number) => {
    const path = pathAt(index)
    if (!path) return
    setActivePath(path)
    if (folderAt(index)) toggle(path)
    else onOpen(path)
  }

  const moveTo = (index: number) => setActivePath(pathAt(Math.min(count - 1, Math.max(0, index))) ?? null)

  const onKeyDown = (event: KeyboardEvent) => {
    const folder = folderAt(active)
    const keys: Record<string, (() => void) | undefined> = {
      ArrowDown: () => moveTo(active + 1),
      ArrowUp: () => moveTo(active - 1),
      PageDown: () => moveTo(active + 15),
      PageUp: () => moveTo(active - 15),
      Enter: () => activate(active),
      Escape: () => (query ? setQuery('') : onEscape()),
      ArrowRight: query ? undefined : () => (folder && !expanded.has(folder) ? toggle(folder, true) : folder && moveTo(active + 1)),
      ArrowLeft: query ? undefined : () => (folder && expanded.has(folder) ? toggle(folder, false) : moveTo(parentOf(rows, active))),
    }
    const run = event.nativeEvent.isComposing ? undefined : keys[event.key]
    if (!run) return
    event.preventDefault()
    run()
  }

  const rowProps = (index: number, path: string) => ({
    id: rowId(index),
    key: path,
    title: changed.has(path) ? `${path} (changed in this pull request)` : path,
    className: `azx-repo-row${index === active ? ' azx-active' : ''}${path === current ? ' azx-current' : ''}`,
    onClick: () => activate(index),
  })

  const renderNode = (index: number) => {
    const { node, depth } = rows[index]!
    const isOpen = node.children ? expanded.has(node.path) : undefined
    const { key, ...props } = rowProps(index, node.path)
    return (
      <div key={key} {...props} role="treeitem" aria-level={depth + 1} aria-expanded={isOpen} aria-selected={index === active} style={{ paddingLeft: 12 + depth * 16 }}>
        <span className="azx-chevron">{node.children && <Icon name={isOpen ? 'ChevronDownMed' : 'ChevronRightMed'} className="small" />}</span>
        <FileIcon path={node.path} kind={!node.children ? 'file' : isOpen ? 'open-folder' : 'folder'} material={materialIcons} />
        <span className="azx-repo-name">{node.name}</span>
        {(changed.has(node.path) || (node.children && changedFolders.has(node.path))) && <span className="azx-changed-dot" />}
      </div>
    )
  }

  const renderMatch = (index: number) => {
    const match = results!.matches[index]!
    const { key, ...props } = rowProps(index, match.path)
    return (
      <div key={key} {...props} role="option" aria-selected={index === active} style={{ paddingLeft: 12 }}>
        <FileIcon path={match.path} kind="file" material={materialIcons} />
        <MatchedPath match={match} />
        {changed.has(match.path) && <span className="azx-changed-dot" />}
      </div>
    )
  }

  return (
    <div className="azx-repo-tree" onKeyDown={onKeyDown} onMouseDown={(event) => event.target !== input.current && event.preventDefault()}>
      <div className="azx-repo-search">
        <Icon name="Search" />
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={LIST_ID}
          aria-activedescendant={count > 0 ? rowId(active) : undefined}
          aria-label="Search files by name or path"
          placeholder="Search files"
          spellCheck={false}
          autoComplete="off"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActivePath(event.target.value.trim() ? null : current)
          }}
        />
      </div>
      {count === 0 ? (
        <div className="azx-repo-note">{typed ? 'No files match.' : 'No files.'}</div>
      ) : (
        <VirtualList
          key={results ? 'results' : 'tree'}
          id={LIST_ID}
          role={results ? 'listbox' : 'tree'}
          label="Repository files"
          count={count}
          rowHeight={ROW_HEIGHT}
          active={active}
          renderRow={results ? renderMatch : renderNode}
        />
      )}
      {results && results.total > MAX_RESULTS && (
        <div className="azx-repo-note azx-repo-more">
          Best {MAX_RESULTS} of {results.total.toLocaleString()} matches
        </div>
      )}
    </div>
  )
}

function parentOf(rows: TreeRow[], index: number): number {
  const depth = rows[index]?.depth ?? 0
  for (let above = index - 1; above >= 0; above--) if (rows[above]!.depth < depth) return above
  return index
}

function MatchedPath({ match: { path, positions } }: { match: FileMatch }) {
  const nameStart = path.lastIndexOf('/') + 1
  const matched = new Set(positions)
  const mark = (from: number, to: number): ReactNode[] =>
    [...path.slice(from, to)].map((letter, offset) => (matched.has(from + offset) ? <b key={offset}>{letter}</b> : letter))
  return (
    <>
      <span className="azx-repo-name">{mark(nameStart, path.length)}</span>
      <span className="azx-repo-folder">{mark(1, Math.max(1, nameStart - 1))}</span>
    </>
  )
}
