import { useEffect, useEffectEvent, useRef } from 'react'
import { useAnchors } from '@/app/dom'
import { repoUrl } from '@/app/route'
import type { Settings } from '@/app/settings'
import { useKnownPullRequests, useMe, useThreadsOf } from '@/azdo/queries'
import type { RepoRef } from '@/domain/model'
import { countViews, isSet, matches, NO_FILTER, type PrFacts, type PrFilter } from '@/domain/prFilter'
import { threadsToResolve } from '@/domain/prompts'
import { FilterBar } from './FilterBar'
import { SectionTabs } from './SectionTabs'
import { useAllRows, useHiddenRows, useSections, type Row } from './sections'
import { useSessionState } from './useSessionState'
import './pr-filters.css'

const BAR_END = '.repos-pr-listing-filterbar .vss-FilterBar--right-items'
const CLEAR = '.repos-pr-listing-filterbar .vss-FilterBar--action-clear'

const byName = new Intl.Collator(undefined, { numeric: true }).compare

/** Filters for the PR list, and tabs inside the sections that hold only the user's own PRs. */
export function PrFilters({ repoRef, settings }: { repoRef: RepoRef; settings: Settings }) {
  const sections = useSections()
  const [nativeBarEnd] = useAnchors(BAR_END)
  const barEnd = settings.prFilters ? nativeBarEnd : undefined
  const [saved, setFilter] = useSessionState(`azx-pr-filter:${repoUrl(repoRef)}`, NO_FILTER)
  const [chosenViews, setChosenViews] = useSessionState<Record<string, string>>(`azx-pr-views:${repoUrl(repoRef)}`, {})
  const filter = barEnd ? saved : NO_FILTER
  const filtering = isSet(filter)
  useOpenBar(barEnd !== undefined, settings.prFilters && isSet(saved))
  useClearButton(() => settings.prFilters && setFilter(NO_FILTER))
  useAllRows({ onMine: barEnd !== undefined || settings.sectionTabs, onActive: filtering })

  const rows = sections.flatMap((section) => section.rows)
  const askedSections = sections.filter(({ title }) => filtering || (settings.sectionTabs && title))
  const asked = new Set(askedSections.flatMap((section) => section.rows.map(({ prId }) => prId)))
  const me = useMe(repoRef.orgUrl)
  const prs = useKnownPullRequests(repoRef, [...asked])
  const threads = useThreadsOf(repoRef, [...asked])
  const meId = me.data?.id ?? null
  const factsOf = ({ prId, updated }: Row): PrFacts => {
    const open = threads.get(prId)
    return {
      tags: prs.get(prId)?.tags,
      conflicts: prs.get(prId)?.hasConflicts,
      openComments: open && !me.isPending ? threadsToResolve(open, meId, settings.reviewBots).length > 0 : undefined,
      updated,
    }
  }

  const now = Date.now()
  const facts = new Map(rows.map((row) => [row, factsOf(row)]))
  const fits = (row: Row, wanted: PrFilter) => matches(wanted, facts.get(row)!, now)
  const tabbed = sections.flatMap(({ title, hasNativeTabs, hasMore, rows: own }) => {
    const isMine = meId !== null && own.length > 0 && own.every(({ prId }) => prs.get(prId)?.author.id === meId)
    if (!settings.sectionTabs || !title || hasNativeTabs || !isMine) return []
    const views = countViews(own.filter((row) => fits(row, filter)).map((row) => facts.get(row)!), now)
    if (views.length < 2) return []
    const name = title.firstElementChild?.textContent ?? ''
    return [{ title, name, hasMore, rows: own, views, selected: views.find(({ id }) => id === chosenViews[name]) ?? views[0]! }]
  })
  const onOtherTab = new Set(tabbed.flatMap(({ rows: own, selected }) => own.filter((row) => !fits(row, selected.filter))))
  useHiddenRows(sections, (row) => !fits(row, filter) || onOtherTab.has(row))

  // Active draws its rows as the user scrolls, so there the tags come from every open PR.
  const tagged = sections.some(({ title }) => title) ? rows.flatMap(({ prId }) => prs.get(prId) ?? []) : [...prs.values()]
  const tags = new Set([...tagged.flatMap((pr) => pr.tags), ...filter.tags])

  return (
    <>
      {barEnd && (
        <FilterBar
          end={barEnd}
          tags={[...tags].sort(byName)}
          filter={filter}
          onChange={setFilter}
          status={filtering ? `${rows.filter((row) => fits(row, filter)).length} of ${rows.length}` : ''}
        />
      )}
      {tabbed.map(({ title, name, hasMore, views, selected }, index) => (
        <SectionTabs
          key={index}
          title={title}
          hasMore={hasMore}
          tabs={views}
          selected={selected.id}
          onSelect={(id) => setChosenViews({ ...chosenViews, [name]: id })}
        />
      ))}
    </>
  )
}

/** Mine opens with its filter bar closed. A saved filter opens it, as Azure DevOps does for its own filters. */
function useOpenBar(isOpen: boolean, hasSaved: boolean) {
  const [toggle] = useAnchors('#__bolt-filter')
  const settled = useRef(false)
  useEffect(() => {
    if (settled.current || !toggle) return
    settled.current = true
    if (hasSaved && !isOpen) toggle.click()
  }, [toggle, hasSaved, isOpen])
}

function useClearButton(onClear: () => void) {
  const clear = useEffectEvent(onClear)
  useEffect(() => {
    const onClick = (event: Event) => {
      if ((event.target as Element).closest(CLEAR)) clear()
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])
}
