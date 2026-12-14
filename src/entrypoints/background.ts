import { dropOldCommits } from '@/azdo/commitCache'

export default defineBackground(() => {
  browser.action.onClicked.addListener(() => browser.runtime.openOptionsPage())
  browser.runtime.onStartup.addListener(() => void dropOldCommits())
})
