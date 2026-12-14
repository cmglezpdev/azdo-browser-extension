import type { PrRoute } from '@/app/App'
import { Slot, useAnchors, useDomValue } from '@/app/dom'
import { useWorkTimes } from '@/azdo/queries'
import { describeWorkTime, type WorkTime } from '@/domain/workTime'
import './work-items.css'

/** The work item of the row that holds `element`. */
function rowWorkItemId(element: Element): number | null {
  const link = element.closest('[role="row"]')?.querySelector<HTMLAnchorElement>('a[href*="/_workitems/edit/" i]')
  return Number(/\/_workitems\/edit\/(\d+)/i.exec(link?.href ?? '')?.[1]) || null
}

export function WorkItemTimes({ route: { repoRef } }: { route: PrRoute }) {
  const states = useAnchors('.linked-wit-pr-details .work-item-state')
  // Azure DevOps reuses rows, so this renders again when a link changes.
  useDomValue(() => states.map(rowWorkItemId).join())
  const rows = states.flatMap((state) => {
    const id = rowWorkItemId(state)
    return id === null ? [] : [{ id, state }]
  })
  const { data: times } = useWorkTimes(
    repoRef,
    rows.map(({ id }) => id),
  )
  return rows.map(({ id, state }) => (
    <Slot key={id} anchor={state} place="after" className="azx-work-time">
      <Time time={times?.get(id)} />
    </Slot>
  ))
}

function Time({ time }: { time: WorkTime | undefined }) {
  const described = time && describeWorkTime(time)
  return described && <span title={described.tooltip}>&nbsp;· {described.text}</span>
}
