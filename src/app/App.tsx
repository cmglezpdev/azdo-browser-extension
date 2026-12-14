import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from '@/azdo/queries'
import { AutoClose } from '@/features/auto-close/AutoClose'
import { Blame } from '@/features/blame/Blame'
import { PrFiles } from '@/features/pr-files/PrFiles'
import { PrList } from '@/features/pr-list/PrList'
import { PrPage } from '@/features/pr-page/PrPage'
import { parseRoute, type Route } from './route'
import { useSettings, type Settings } from './settings'
import { ToastProvider } from './toast'

export type PrRoute = Extract<Route, { kind: 'pr' }>

export function App({ href }: { href: string }) {
  const settings = useSettings()
  if (!settings) return null
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <Features route={parseRoute(href)} settings={settings} />
      </ToastProvider>
    </QueryClientProvider>
  )
}

function Features({ route, settings }: { route: Route; settings: Settings }) {
  switch (route.kind) {
    case 'pr-list':
      return (
        <>
          <AutoClose repoRef={route.repoRef} prId={null} settings={settings} />
          <PrList repoRef={route.repoRef} settings={settings} />
        </>
      )
    case 'pr':
      return (
        <>
          <AutoClose repoRef={route.repoRef} prId={route.prId} settings={settings} />
          <PrPage key={route.prId} route={route} settings={settings} />
          {route.tab === 'files' && (
            <>
              <PrFiles key={`files-${route.prId}`} route={route} settings={settings} />
              <Blame key={`blame-${route.prId}`} route={route} />
            </>
          )}
        </>
      )
    case 'other':
      return null
  }
}
