import type { PrRoute } from '@/app/App'
import type { Settings } from '@/app/settings'
import { usePullRequest } from '@/azdo/queries'
import { DefaultFilter } from './DefaultFilter'
import { PromptMenu } from './PromptMenu'
import { StackBar } from './StackBar'
import { TargetBranch } from './TargetBranch'
import { ThreadPrompts } from './ThreadPrompts'
import './pr-page.css'

export function PrPage({ route, settings }: { route: PrRoute; settings: Settings }) {
  const { data: pr } = usePullRequest(route.repoRef, route.prId)
  if (!pr) return null
  return (
    <>
      <TargetBranch pr={pr} />
      <PromptMenu pr={pr} settings={settings} />
      <StackBar repoRef={route.repoRef} prId={route.prId} />
      {settings.openActiveComments && <DefaultFilter pr={pr} settings={settings} />}
      {route.tab === 'overview' && <ThreadPrompts pr={pr} settings={settings} />}
    </>
  )
}
