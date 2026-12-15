import type { PrRoute } from '@/app/App'
import type { Settings } from '@/app/settings'
import { usePullRequest } from '@/azdo/queries'
import { DefaultFilter } from './DefaultFilter'
import { PromptMenu } from './PromptMenu'
import { StackBar } from './StackBar'
import { ThreadPrompts } from './ThreadPrompts'
import './pr-page.css'

export function PrPage({ route, settings }: { route: PrRoute; settings: Settings }) {
  const { openActiveComments, mergeOrder, promptMenu, commentPrompts } = settings
  const needsPr = openActiveComments || promptMenu || commentPrompts
  const { data: pr } = usePullRequest(route.repoRef, route.prId, needsPr)
  return (
    <>
      {mergeOrder && <StackBar repoRef={route.repoRef} prId={route.prId} />}
      {pr && (
        <>
          {promptMenu && <PromptMenu pr={pr} settings={settings} />}
          {openActiveComments && <DefaultFilter pr={pr} settings={settings} />}
          {commentPrompts && route.tab === 'overview' && <ThreadPrompts pr={pr} settings={settings} />}
        </>
      )}
    </>
  )
}
