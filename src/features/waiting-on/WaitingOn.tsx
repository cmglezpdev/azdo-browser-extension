import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { PrRoute } from '@/app/App'
import { Slot, useAnchors } from '@/app/dom'
import { usePrStates, usePullRequest, useThreads } from '@/azdo/queries'
import { IconButton } from '@/features/pr-page/buttons'
import { setHidden, useHidden } from './hidden'
import { linkKey, linksOfAuthor, repoRefFrom } from './list'
import { groupOf, PrRow, type Group } from './PrRow'
import { SignIns } from './SignIns'
import './waiting-on.css'

const ORDER: Group[] = ['open', 'abandoned', 'unknown', 'loading', 'merged']

/** The last section of the sidebar that is not ours. Work items loads after the others. */
const LAST_SECTION = '.repos-overview-right-pane > :nth-last-child(1 of :not(.azx))'

const buttonsIn = (root: HTMLElement) => [...root.querySelectorAll('button')]

export function WaitingOn({ route: { repoRef, prId } }: { route: PrRoute }) {
  const [section] = useAnchors(LAST_SECTION)
  const { data: pr } = usePullRequest(repoRef, prId)
  const { data: threads } = useThreads(repoRef, prId)
  const page = linkKey({ repoRef, prId })
  const hidden = useHidden(page)
  const links = pr && threads ? linksOfAuthor(pr, threads) : []
  const prs = links.map((link) => ({ key: linkKey(link), repoRef: repoRefFrom(repoRef.orgUrl, link), prId: link.prId }))
  const states = usePrStates(prs)
  const root = useRef<HTMLDivElement>(null)
  const focusAt = useRef(-1)

  // The focused button goes away with its row. The one that takes its place gets the focus.
  useLayoutEffect(() => {
    if (focusAt.current < 0 || !root.current) return
    const buttons = buttonsIn(root.current)
    ;(buttons[focusAt.current] ?? buttons.at(-1))?.focus()
    focusAt.current = -1
  }, [hidden])

  if (!section || !hidden || prs.length === 0) return null

  const items = prs.map((item, index) => ({ ...item, state: states[index]! }))
  const shown = items.filter(({ key }) => !hidden.includes(key))
  const groups = ORDER.map((name) => ({ name, items: shown.filter(({ state }) => groupOf(state) === name) })).filter((group) => group.items.length > 0)
  const merged = groups.find(({ name }) => name === 'merged')?.items ?? []

  const move = (key: string, hide: boolean) => {
    focusAt.current = buttonsIn(root.current!).indexOf(document.activeElement as HTMLButtonElement)
    void setHidden(page, key, hide)
  }
  const toRow = ({ key, ...item }: (typeof items)[number]) => (
    <PrRow key={key} {...item}>
      {hidden.includes(key) ? (
        <IconButton icon="Undo" label={`Bring back !${item.prId}`} onClick={() => move(key, false)} />
      ) : (
        <IconButton icon="Cancel" label={`Hide !${item.prId} in this browser`} onClick={() => move(key, true)} />
      )}
    </PrRow>
  )

  return (
    <Slot anchor={section} place="after" className="azx-waiting">
      <div ref={root} className="flex-column rhythm-vertical-8">
        <Header />
        <div>
          {shown.length > 0 && (
            <div className="azx-waiting-count body-s secondary-text">
              {merged.length === shown.length ? 'All merged' : groups.map((group) => `${group.items.length} ${group.name}`).join(', ')}
            </div>
          )}
          <ul aria-label="Waiting on">{groups.flatMap((group) => (group.name === 'merged' ? [] : group.items)).map(toRow)}</ul>
          <Fold name="merged">{merged.map(toRow)}</Fold>
          <SignIns prs={shown} />
          <Fold name="hidden">{items.filter(({ key }) => hidden.includes(key)).map(toRow)}</Fold>
        </div>
      </div>
    </Slot>
  )
}

const Header = () => (
  <div className="no-padding bolt-header-with-commandbar bolt-header flex-row flex-noshrink flex-start bolt-header-no-spacing-defined">
    <div className="bolt-header-content-area flex-row flex-grow flex-self-stretch">
      <div className="bolt-header-title-area flex-column flex-grow scroll-hidden">
        <div className="bolt-header-title-row flex-row flex-baseline">
          <div aria-level={2} className="bolt-header-title body-xl m" role="heading">
            Waiting on
          </div>
        </div>
      </div>
    </div>
  </div>
)

function Fold({ name, children }: { name: string; children: ReactNode[] }) {
  const [open, setOpen] = useState(false)
  if (children.length === 0) return null
  return (
    <>
      <button type="button" className="azx-waiting-fold body-s secondary-text" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="fluent-icons-enabled" aria-hidden="true">
          <span className={`fabric-icon ms-Icon--${open ? 'ChevronDownMed' : 'ChevronRightMed'} small`} />
        </span>
        {children.length} {name}
      </button>
      {open && <ul aria-label={name}>{children}</ul>}
    </>
  )
}
