import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PrRoute } from '@/app/App'
import { Slot, useAnchors } from '@/app/dom'
import { prUrl } from '@/app/route'
import { saveSettings, type Settings } from '@/app/settings'
import { useDiff, useOwnership, usePullRequest, useRepoFiles, type Ownership } from '@/azdo/queries'
import { matchesAny } from '@/domain/globs'
import { FileViewer } from './FileViewer'
import { openDiff, useNativeFiles, useNativePick, useTreeRules, type FileTag } from './nativeTree'
import { RepoTree } from './RepoTree'
import { HideToggle, ModeSwitch, type TreeMode } from './Toolbar'
import './pr-files.css'

const MODE_KEY = 'azx-tree-mode'
const readMode = (): TreeMode => (sessionStorage.getItem(MODE_KEY) === 'repository' ? 'repository' : 'changes')

export function PrFiles({ route, settings }: { route: PrRoute; settings: Settings }) {
  const { repoRef, prId, filePath } = route
  const { data: pr } = usePullRequest(repoRef, prId)
  const ownership = useOwnership(pr)
  const { data: diff } = useDiff(repoRef, pr?.targetCommit, pr?.sourceCommit)
  const nativeFiles = useNativeFiles()

  const [mode, setMode] = useState(readMode)
  const [switched, setSwitched] = useState(false)
  const [viewing, setViewing] = useState<string | null>(null)
  const repoFiles = useRepoFiles(repoRef, pr?.sourceCommit, mode === 'repository')

  const [filterButton] = useAnchors('.repos-compare-toolbar .repos-compare-filter')
  const [treePane] = useAnchors('.repos-changes-explorer-splitter > .vss-Splitter--pane-fixed')
  const [diffPane] = useAnchors('.repos-changes-explorer-splitter > .vss-Splitter--pane-flexible')

  const isTest = useMemo(() => matchesAny(settings.testGlobs), [settings.testGlobs])
  const isTheirs = useCallback((path: string) => ownership?.files.get(path)?.kind === 'theirs', [ownership])
  const isHidden = useCallback(
    (path: string) => (settings.hideTests && isTest(path)) || (settings.hideOtherPrFiles && isTheirs(path)),
    [settings.hideTests, settings.hideOtherPrFiles, isTest, isTheirs],
  )
  const tagOf = useCallback((path: string) => fileTag(ownership, path), [ownership])
  useTreeRules(nativeFiles, { isHidden, tagOf })

  const closeViewer = useCallback(() => setViewing(null), [])
  useEffect(closeViewer, [filePath, closeViewer])
  useNativePick(treePane, closeViewer)

  const changed = useMemo(() => new Set([...nativeFiles, ...(diff?.files.keys() ?? [])]), [nativeFiles, diff])
  const allFiles = repoFiles.data
  const listed = useMemo(() => (settings.hideTests ? allFiles?.filter((path) => !isTest(path)) : allFiles), [allFiles, settings.hideTests, isTest])
  const hiddenTests = mode === 'repository' && allFiles && listed ? allFiles.length - listed.length : nativeFiles.filter(isTest).length

  const changeMode = (next: TreeMode) => {
    sessionStorage.setItem(MODE_KEY, next)
    setSwitched(true)
    setMode(next)
  }

  const openFile = (path: string) => {
    if (!changed.has(path)) return setViewing(path)
    closeViewer()
    void openDiff(path, `${prUrl(repoRef, prId)}?_a=files&path=${encodeURIComponent(path)}`)
  }

  return (
    <>
      {filterButton && (
        <Slot anchor={filterButton} place="after" className="azx-files-toolbar">
          <ModeSwitch mode={mode} onChange={changeMode} />
          <HideToggle
            icon="TestBeaker"
            label="Hide tests"
            what="tests"
            title="Hide the files that match the test patterns in the settings"
            on={settings.hideTests}
            hidden={hiddenTests}
            onChange={(hideTests) => void saveSettings({ hideTests })}
          />
          {ownership && ownership.dependencies.length > 0 && (
            <HideToggle
              icon="Contact"
              label="Only my changes"
              what="from other PRs"
              title="Hide the files that come from other pull requests merged into this one"
              on={settings.hideOtherPrFiles}
              hidden={nativeFiles.filter(isTheirs).length}
              onChange={(hideOtherPrFiles) => void saveSettings({ hideOtherPrFiles })}
            />
          )}
        </Slot>
      )}
      {mode === 'repository' && treePane && (
        <Slot anchor={treePane} place="append" className="azx-repo-pane">
          {listed ? (
            <RepoTree
              files={listed}
              changed={changed}
              current={viewing ?? filePath}
              autoFocus={switched}
              onOpen={openFile}
              onEscape={() => (viewing ? closeViewer() : changeMode('changes'))}
            />
          ) : (
            <div className="azx-repo-note" role="status">
              {repoFiles.error ? `The files did not load. ${repoFiles.error.message}` : 'Loading files…'}
            </div>
          )}
        </Slot>
      )}
      {viewing && pr && diffPane && (
        <FileViewer key={viewing} pane={diffPane} repoRef={repoRef} commit={pr.sourceCommit} path={viewing} onClose={closeViewer} />
      )}
    </>
  )
}

function fileTag(ownership: Ownership | undefined, path: string): FileTag | null {
  const owner = ownership?.files.get(path)
  if (!owner || owner.kind === 'mine') return null
  const prs = owner.prIds.map((id) => `!${id}`).join(' ')
  return { kind: owner.kind, text: owner.kind === 'theirs' ? prs : `also ${prs}` }
}
