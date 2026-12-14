import { useDomValue } from '@/app/dom'
import { parseRoute } from '@/app/route'

const PR_LINK = 'a[href*="/pullrequest/" i]'

/** The PR of the row that holds `element`, or that `element` is. */
export function rowPrId(element: Element): number | null {
  const row = element.closest('[role="row"]')
  const link = row?.matches(PR_LINK) ? row : row?.querySelector(PR_LINK)
  const route = link instanceof HTMLAnchorElement ? parseRoute(link.href) : null
  return route?.kind === 'pr' ? route.prId : null
}

/** Azure DevOps reuses rows, so this follows the row's link. */
export const useRowPrId = (element: Element): number | null => useDomValue(() => rowPrId(element))
