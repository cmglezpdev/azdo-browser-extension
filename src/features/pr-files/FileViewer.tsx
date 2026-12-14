import { useQuery } from '@tanstack/react-query'
import { useLayoutEffect, useRef, useState } from 'react'
import { Slot } from '@/app/dom'
import { repoUrl } from '@/app/route'
import { getFileText } from '@/azdo/client'
import { ATTR, send } from '@/bridge/protocol'
import type { RepoRef } from '@/domain/model'
import { FileIcon } from '@/features/file-icons/FileIcon'
import { Icon } from './Icon'

interface FileViewerProps {
  pane: Element
  repoRef: RepoRef
  commit: string
  path: string
  materialIcons: boolean
  onClose: () => void
}

const MAX_CHARS = 5_000_000
const COPIED_MS = 2000

function problemWith(text: string): string | null {
  if (text.slice(0, 8000).includes('\0')) return 'This is a binary file, so there is no text to show.'
  if (text.length > MAX_CHARS) return `This file is too large to show here (${Math.round(text.length / 1_000_000)} MB).`
  return null
}

/** Covers the native diff with one file. Give it a `key` with the path: it shows one file in its life. */
export function FileViewer({ pane, repoRef, commit, path, materialIcons, onClose }: FileViewerProps) {
  const { data: text, error } = useQuery({
    queryKey: ['file-text', repoRef, commit, path],
    queryFn: () => getFileText(repoRef, commit, path),
    staleTime: Infinity,
  })
  const view = useRef<HTMLDivElement>(null)
  const problem = error ? `The file did not load. ${error.message}` : text === undefined ? null : problemWith(text)
  const readable = text !== undefined && !problem

  // The effect lives above the Slot, so it runs while the view is still in the page and its events reach the bridge.
  useLayoutEffect(() => {
    const element = view.current
    if (!readable || !element) return
    send(element, 'azx:show-file', { path, text })
    return () => void send(element, 'azx:close-file', null)
  }, [readable, path, text])

  const nameStart = path.lastIndexOf('/') + 1
  const reposUrl = `${repoUrl(repoRef)}?path=${encodeURIComponent(path)}&version=GC${commit}`
  return (
    <Slot anchor={pane} place="append" className="azx-file-viewer">
      <section aria-label={path}>
        <header>
          <FileIcon path={path} kind="file" material={materialIcons} />
          <h2 title={path}>
            <span className="azx-file-folder">{path.slice(0, nameStart)}</span>
            <span className="azx-file-name">{path.slice(nameStart)}</span>
          </h2>
          <span className="azx-file-note">Not changed in this pull request</span>
          <CopyPath path={path} />
          <a className={ICON_BUTTON} href={reposUrl} target="_blank" rel="noreferrer" title="Open in Repos" aria-label="Open in Repos">
            <Icon name="NavigateExternalInline" />
          </a>
          <button type="button" className={ICON_BUTTON} title="Close and go back to the changes" aria-label="Close file" onClick={onClose}>
            <Icon name="Cancel" />
          </button>
        </header>
        {problem || text === undefined ? (
          <div className="azx-file-message" role="status">
            {problem ?? 'Loading…'}
            {problem && (
              <a href={reposUrl} target="_blank" rel="noreferrer">
                Open it in Repos
              </a>
            )}
          </div>
        ) : (
          <div ref={view} className="azx-file-view" {...{ [ATTR.path]: path, [ATTR.commit]: commit }} />
        )}
      </section>
    </Slot>
  )
}

const ICON_BUTTON = 'bolt-button bolt-icon-button enabled subtle icon-only bolt-focus-treatment'

function CopyPath({ path }: { path: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(path.slice(1))
    setCopied(true)
    setTimeout(() => setCopied(false), COPIED_MS)
  }
  const label = copied ? 'Path copied' : 'Copy path'
  return (
    <button type="button" className={ICON_BUTTON} title={label} aria-label={label} onClick={() => void copy()}>
      <Icon name={copied ? 'CheckMark' : 'Copy'} />
    </button>
  )
}
