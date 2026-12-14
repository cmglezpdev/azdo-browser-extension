import { startPageBridge } from '@/bridge/page'

export default defineContentScript({
  matches: ['https://dev.azure.com/*', 'https://*.visualstudio.com/*'],
  world: 'MAIN',
  main: startPageBridge,
})
