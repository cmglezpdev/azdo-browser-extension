import { useRef, useState, type ReactNode } from 'react'
import type { PrRoute } from '@/app/App'
import { Slot, useAnchors } from '@/app/dom'
import { prUrl } from '@/app/route'
import { useToast } from '@/app/toast'
import { keys, queryClient, useMe, usePrStates, usePullRequest, useThreads, type PrState } from '@/azdo/queries'
import type { RepoRef } from '@/domain/model'
import { IconButton } from '@/features/pr-page/buttons'
import { Popover } from '@/features/pr-page/Floating'
import { AddPr } from './AddPr'
import { linkKey, orgOf, readList, repoRefFrom, type ListEntry } from './list'
import { groupOf, PrRow, type Group } from './PrRow'
import { removeFromList, type Target } from './saveList'
import './waiting-on.css'

interface Item extends ListEntry {
  repoRef: RepoRef
  state: PrState
}

/** What still holds this pull request back comes first. */
const ORDER: Group[] = ['open', 'abandoned', 'unknown', 'loading', 'merged']

/** The last section of the sidebar that is not ours. Work items loads after the others. */
const LAST_SECTION = '.repos-overview-right-pane > :nth-last-child(1 of :not(.azx))'

/** The pull requests that this one waits on, in the sidebar of the overview. */
export function WaitingOn({ route: { repoRef, prId } }: { route: PrRoute }) {
  const [section] = useAnchors(LAST_SECTION)
  const { data: pr } = usePullRequest(repoRef, prId)
  const { data: threads } = useThreads(repoRef, prId)
  const me = useMe(repoRef.orgUrl)
  const entries = readList(threads ?? [], me.data?.id ?? null)
  const refs = entries.map(({ link }) => ({ repoRef: repoRefFrom(repoRef.orgUrl, link), prId: link.prId }))
  const states = usePrStates(refs)
  const remove = useRemove()
  const root = useRef<HTMLDivElement>(null)

  if (!section || !pr || !threads || me.isPending) return null
  const target = me.data && pr.status === 'active' ? { repoRef, prId, meId: me.data.id } : null
  if (!target && entries.length === 0) return null

  const items = entries.map((entry, index): Item => ({ ...entry, repoRef: refs[index]!.repoRef, state: states[index]! }))
  const groups = ORDER.map((name) => ({ name, items: items.filter(({ state }) => groupOf(state) === name) })).filter((group) => group.items.length > 0)
  const toRow = ({ link, own, ...row }: Item) => (
    <PrRow key={linkKey(link)} prId={link.prId} {...row}>
      {target && own && <IconButton icon="Cancel" label={`Remove !${link.prId} from the list`} onClick={() => void remove(target, link, root.current!)} />}
    </PrRow>
  )
  const merged = groups.find(({ name }) => name === 'merged')?.items ?? []
  const others = groups.flatMap((group) => (group.name === 'merged' ? [] : group.items))

  return (
    <Slot anchor={section} place="after" className="azx-waiting">
      <div ref={root} className="flex-column rhythm-vertical-8">
        <Header>{target && (
            <AddButton>
              <AddPr target={target} pr={pr} threads={threads} entries={entries} />
            </AddButton>
          )}</Header>
        {items.length === 0 ? (
          <div className="repos-pr-no-items-well">No pull requests</div>
        ) : (
          <div>
            <div className="azx-waiting-count body-s secondary-text">
              {merged.length === items.length ? 'All merged' : groups.map((group) => `${group.items.length} ${group.name}`).join(', ')}
            </div>
            <ul aria-label="Waiting on">{others.map(toRow)}</ul>
            {merged.length > 0 && <Merged count={merged.length}>{merged.map(toRow)}</Merged>}
            <SignIns items={items} />
          </div>
        )}
      </div>
    </Slot>
  )
}

/** Removes a pull request from the list, with an undo. */
function useRemove() {
  const toast = useToast()
  return async (target: Target, link: ListEntry['link'], root: HTMLElement) => {
    const refresh = () => queryClient.invalidateQueries({ queryKey: keys.threads(target.repoRef, target.prId) })
    try {
      const undo = await removeFromList(target, link)
      focusNeighbor(root)
      void refresh()
      if (!undo) return
      const runUndo = () =>
        undo()
          .catch((error: Error) => toast({ text: `Could not undo: ${error.message}` }))
          .finally(refresh)
      toast({ text: `Removed !${link.prId} from your list`, action: { label: 'Undo', run: () => void runUndo() } })
    } catch (error) {
      toast({ text: `Could not remove !${link.prId}: ${(error as Error).message}` })
    }
  }
}

/** The focused remove button goes away with its row. */
function focusNeighbor(root: HTMLElement) {
  const buttons = [...root.querySelectorAll<HTMLElement>('li button')]
  const at = buttons.indexOf(document.activeElement as HTMLElement)
  if (at >= 0) (buttons[at + 1] ?? buttons[at - 1] ?? root.querySelector<HTMLElement>('[role="toolbar"] button'))?.focus()
}

/** The same markup as the Work items section above it. */
const Header = ({ children }: { children: ReactNode }) => (
  <div className="no-padding bolt-header-with-commandbar bolt-header flex-row flex-noshrink flex-start bolt-header-no-spacing-defined">
    <div className="bolt-header-content-area flex-row flex-grow flex-self-stretch">
      <div className="bolt-header-title-area flex-column flex-grow scroll-hidden">
        <div className="bolt-header-title-row flex-row flex-baseline">
          <div aria-level={2} className="bolt-header-title body-xl m" role="heading">
            Waiting on
          </div>
        </div>
      </div>
      {children}
    </div>
  </div>
)

function AddButton({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <div ref={ref} className="flex-self-start bolt-header-commandbar bolt-button-group flex-row" role="toolbar" aria-label="Waiting on">
      <IconButton icon="Add" label="Add a pull request" look="header" expanded={open} onClick={() => setOpen(!open)} />
      {open && (
        <Popover anchor={ref.current!} align="end" label="Add a pull request" className="azx-waiting-add" onClose={() => setOpen(false)}>
          {children}
        </Popover>
      )}
    </div>
  )
}

/** One line for each organization that the user is signed out of. */
function SignIns({ items }: { items: Item[] }) {
  const byOrg = Map.groupBy(
    items.filter(({ state }) => state.kind === 'signed-out'),
    ({ repoRef }) => orgOf(repoRef.orgUrl),
  )
  return [...byOrg].map(([org, [first, ...rest]]) => (
    <div key={org} className="azx-waiting-sign-in body-s flex-row flex-center">
      <span className="flex-grow">
        Sign in to {org} to see {rest.length === 0 ? '1 status' : `${rest.length + 1} statuses`}
      </span>
      <a
        className="bolt-button bolt-link-button enabled bolt-focus-treatment flex-noshrink"
        href={prUrl(first!.repoRef, first!.link.prId)}
        target="_blank"
        rel="noreferrer"
        aria-label={`Sign in to ${org}`}
      >
        Sign in
      </a>
    </div>
  ))
}

function Merged({ count, children }: { count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="azx-waiting-fold body-s secondary-text" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="fluent-icons-enabled" aria-hidden="true">
          <span className={`fabric-icon ms-Icon--${open ? 'ChevronDownMed' : 'ChevronRightMed'} small`} />
        </span>
        {count} merged
      </button>
      {open && <ul aria-label="Merged">{children}</ul>}
    </>
  )
}
