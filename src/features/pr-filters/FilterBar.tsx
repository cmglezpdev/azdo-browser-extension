import { Slot } from '@/app/dom'
import { UPDATED_RANGES, type PrFilter, type UpdatedRange } from '@/domain/prFilter'
import { FilterItem } from './FilterItem'

const COMMENTS = [
  { value: true, label: 'Open comments from others' },
  { value: false, label: 'No open comments from others' },
]
const CONFLICTS = [
  { value: true, label: 'Has conflicts' },
  { value: false, label: 'No conflicts' },
]
const UPDATED = Object.entries(UPDATED_RANGES).map(([value, { label }]) => ({ value: value as UpdatedRange, label }))

const asList = <T,>(value: T | null) => (value === null ? [] : [value])

interface FilterBarProps {
  /** The end of the native filter bar, with its X. */
  end: Element
  tags: string[]
  filter: PrFilter
  onChange: (filter: PrFilter) => void
  /** How many PRs pass, such as "3 of 16". Empty when no filter is on. */
  status: string
}

export function FilterBar({ end, tags, filter, onChange, status }: FilterBarProps) {
  const set = (change: Partial<PrFilter>) => onChange({ ...filter, ...change })
  return (
    <Slot anchor={end} place="before" className="azx-filters">
      <FilterItem
        label="Tags"
        multiple
        empty="No tags on these pull requests"
        options={tags.map((tag) => ({ value: tag, label: tag }))}
        selected={filter.tags}
        onChange={(selected) => set({ tags: selected })}
      />
      <FilterItem
        label="Comments"
        options={COMMENTS}
        selected={asList(filter.openComments)}
        onChange={([openComments = null]) => set({ openComments })}
      />
      <FilterItem label="Conflicts" options={CONFLICTS} selected={asList(filter.conflicts)} onChange={([conflicts = null]) => set({ conflicts })} />
      <FilterItem label="Updated" options={UPDATED} selected={asList(filter.updated)} onChange={([updated = null]) => set({ updated })} />
      <span role="status" className="azx-filter-status">
        {status}
      </span>
    </Slot>
  )
}
