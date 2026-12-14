import { createRoot } from 'react-dom/client'
import { App } from '@/app/App'
import '@/app/styles.css'

export default defineContentScript({
  matches: ['https://dev.azure.com/*', 'https://*.visualstudio.com/*'],
  main(ctx) {
    const container = document.createElement('div')
    container.className = 'azx azx-root'
    document.body.append(container)
    const root = createRoot(container)
    const render = () => root.render(<App href={location.href} />)
    // The event comes before `location` changes, so this waits for the next task.
    ctx.addEventListener(window, 'wxt:locationchange', () => void setTimeout(render))
    ctx.onInvalidated(() => {
      root.unmount()
      container.remove()
    })
    render()
  },
})
