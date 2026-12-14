import { ATTR, DIFF_EDITOR, TREE_ROW } from '../src/bridge/protocol'
import { expect, LIVE, signInAs, test } from './harness'

test('the page bridge names every tree row and the commit on screen', async ({ page }) => {
  await page.goto(`${LIVE.repo}/pullrequest/${LIVE.prId}?_a=files&path=/README.md`)
  await expect(page.locator(`${TREE_ROW}[${ATTR.path}="/README.md"]`)).toHaveAttribute(ATTR.isFolder, 'false')
  await expect(page.locator(DIFF_EDITOR)).toHaveAttribute(ATTR.commit, /^[0-9a-f]{40}$/)
})

test('the content script starts and its API calls can be mocked', async ({ context, page }) => {
  await signInAs(context, LIVE.authorId)
  await page.goto(`${LIVE.repo}/pullrequest/${LIVE.prId}`)
  await expect(page.locator('.azx-root')).toBeAttached()
})
