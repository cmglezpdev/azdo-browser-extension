import { defineConfig } from 'wxt'

export const HOSTS = ['https://dev.azure.com/*', 'https://*.visualstudio.com/*']

export default defineConfig({
  srcDir: 'src',
  publicDir: 'public',
  outDir: process.env.AZX_OUT_DIR ?? '.output',
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Refined AzDO',
    description: 'A faster pull request workflow for Azure DevOps.',
    permissions: ['storage'],
    host_permissions: HOSTS,
    icons: { 16: 'icon-16.png', 48: 'icon-48.png', 128: 'icon-128.png' },
    action: { default_title: 'Refined AzDO settings' },
  },
})
