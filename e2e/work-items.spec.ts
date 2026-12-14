import type { Page } from '@playwright/test'
import { expect, LIVE, mockWorkItems, saveSettings, test, type MockTimes } from './harness'

const PR = `${LIVE.repo}/pullrequest/${LIVE.prId}`

/** The line under the title. Hidden text, such as the date, is left out. */
const details = (page: Page, id: number) =>
  page
    .locator('.linked-wit-pr-details [role=row]')
    .filter({ has: page.locator(`a[href*="/_workitems/edit/${id}/"]`) })
    .locator('.secondary-text:has(> .work-item-state)')
const expectDetails = (page: Page, id: number, text: string | RegExp) => expect(details(page, id)).toHaveText(text, { useInnerText: true })

test('shows the time spent and the estimate next to the state, in place of the date', async ({ context, page }) => {
  const times: MockTimes = { 4: { spent: 3.5, estimate: 8 }, 5: { estimate: 8 } }
  const calls = await mockWorkItems(context, times)
  await page.goto(PR)
  await expectDetails(page, 4, 'To Do · 3.5h / 8h')
  await expect(details(page, 4).getByTitle('3.5h spent of 8h estimated, 4.5h left')).toBeVisible()
  await expectDetails(page, 5, 'To Do · 0h / 8h')
  expect(calls).toHaveLength(1)
  expect(new URL(calls[0]!.url).searchParams.get('ids')).toBe('4,5')

  times[4] = { spent: 3.5 }
  times[5] = {}
  await page.reload()
  await expectDetails(page, 4, 'To Do · 3.5h')
  await expectDetails(page, 5, 'To Do')

  times[5] = null
  await page.reload()
  await expectDetails(page, 4, 'To Do · 3.5h')
  await expectDetails(page, 5, 'To Do')
})

test('reads the time again when the user comes back to the tab', async ({ context, page }) => {
  const times: MockTimes = { 4: { spent: 3.5, estimate: 8 } }
  await mockWorkItems(context, times)
  await page.goto(PR)
  await expectDetails(page, 4, 'To Do · 3.5h / 8h')

  times[4] = { spent: 5, estimate: 8 }
  // Playwright keeps every tab visible, so this stands for the return to the tab.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
  await expectDetails(page, 4, 'To Do · 5h / 8h')
})

test('with the setting off, the date is back', async ({ context, page }) => {
  await mockWorkItems(context, { 4: { spent: 3.5, estimate: 8 } })
  await page.goto(PR)
  await expectDetails(page, 4, 'To Do · 3.5h / 8h')
  await saveSettings(context, { workItemTime: false })
  await expectDetails(page, 4, /^Updated .+\sTo Do$/)
  await saveSettings(context, { workItemTime: true })
  await expectDetails(page, 4, 'To Do · 3.5h / 8h')
})
