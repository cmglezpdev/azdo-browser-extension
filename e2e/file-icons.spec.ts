import type { Locator, Page } from '@playwright/test'
import { ATTR, DIFF_CARD, FILE_ROW, TREE_ROW } from '../src/bridge/protocol'
import { expect, LIVE, mockJson, test, useDarkTheme } from './harness'

const REPO = 'https://dev.azure.com/consultations/hue_out_there/_git/hue_out_there'
/** Adds and edits files in `out`, `src` and the root. */
const COMMIT = `${REPO}/commit/1249a223d7f78af6c19c4a083440165531a9c294`

const TREE = '.repos-file-explorer-tree tr[role=row]'
const TABLE = '.repos-files-hub-page .bolt-table:not(.repos-file-explorer-tree) tr[role=row]'

const row = (page: Page, rows: string, path: string) => page.locator(`:is(${rows})[${ATTR.path}="${path}"]`)
const stockIcon = (item: Locator) => item.locator('.icon-margin.fabric-icon').first()
const card = (page: Page, path: string) => page.locator(`${DIFF_CARD}[${ATTR.path}="${path}"] .repos-change-summary-file-icon`)
const repoFile = (page: Page, name: string) => page.getByRole('treeitem', { name, exact: true }).locator('[data-azx-icon]')

const drawnIcon = (icon: Locator) =>
  icon.evaluate(async (element) => {
    const url = /^url\("(.*)"\)$/.exec(getComputedStyle(element).backgroundImage)?.[1]
    if (!url || getComputedStyle(element, '::before').content !== 'none') return null
    const image = new Image()
    image.src = url
    await image.decode()
    return /\/file-icons\/(.*)\.svg$/.exec(url)?.[1] ?? null
  })

const expectIcon = (icon: Locator, name: string) => expect.poll(() => drawnIcon(icon)).toBe(name)

async function expectIcons(page: Page, rows: string, icons: Record<string, string>) {
  for (const [path, name] of Object.entries(icons)) await expectIcon(stockIcon(row(page, rows, path)), name)
}

test.describe('Repos > Files', () => {
  test('the tree and the table show an icon for each file and folder', async ({ page }) => {
    await page.goto(REPO)
    const icons = {
      '/__test__': 'folder-test',
      '/out': 'folder-dist',
      '/src': 'folder-src',
      '/.eslintrc': 'eslint',
      '/.gitignore': 'git',
      '/azure-pipelines.yml': 'azure-pipelines',
      '/main.js': 'javascript',
      '/package.json': 'nodejs',
      '/README.md': 'readme',
      '/test-report.xml': 'xml',
    }
    await expectIcons(page, TREE, icons)
    await expectIcons(page, TABLE, icons)
  })

  test('every name in the tree starts at the same place', async ({ page }) => {
    await page.goto(REPO)
    await expectIcons(page, TREE, { '/README.md': 'readme', '/main.js': 'javascript' })
    const left = async (path: string) => (await row(page, TREE, path).locator('.text-ellipsis').first().boundingBox())!.x
    expect(await left('/README.md')).toBe(await left('/main.js'))
  })

  test('a folder in the tree opens and closes its icon', async ({ page }) => {
    await page.goto(REPO)
    const folder = row(page, TREE, '/src')
    await expectIcon(stockIcon(folder), 'folder-src')
    await folder.locator('.bolt-tree-expand-button').click()
    await expectIcons(page, TREE, { '/src': 'folder-src-open', '/src/app.js': 'javascript', '/src/middleware': 'folder-middleware' })
    await folder.locator('.bolt-tree-expand-button').click()
    await expectIcon(stockIcon(folder), 'folder-src')
  })

  test('going into a folder gives each row the icon of its new name', async ({ page }) => {
    await page.goto(REPO)
    await expectIcons(page, TABLE, { '/__test__': 'folder-test' })
    await row(page, TABLE, '/__test__').getByRole('link').first().click()
    await expectIcons(page, TABLE, { '/__test__/bridge.test.js': 'test-js', '/__test__/supergoose.js': 'javascript' })
    await expect(page.locator(`:is(${TABLE})[${ATTR.path}="/out"]`)).toHaveCount(0)
    await page.goBack()
    await expectIcons(page, TABLE, { '/__test__': 'folder-test', '/out': 'folder-dist', '/README.md': 'readme' })
  })

  test('a submodule has the icon of a folder', async ({ context, page }) => {
    await context.route(REPO, async (route) => {
      const response = await route.fetch()
      // No public project with a submodule is at hand, so the folder `out` becomes one in the data of the page.
      const body = (await response.text()).replace(/"gitObjectType":2,("commitId":"[0-9a-f]+","path":"\/out"),"isFolder":true/, '"gitObjectType":1,$1')
      await route.fulfill({ response, body })
    })
    await page.goto(REPO)
    await expect(row(page, TREE, '/out').locator('.fabric-icon.repos-submodule')).toBeVisible()
    await expectIcons(page, TREE, { '/out': 'folder-dist' })
  })
})

test.describe('changed files', () => {
  test('a pull request shows the icons in its tree and on its diff cards', async ({ page }) => {
    await page.goto(`${LIVE.repo}/pullrequest/${LIVE.prId}?_a=files`)
    const icons = { '/.gitignore': 'git', '/index.html': 'html', '/README.md': 'readme' }
    await expectIcons(page, TREE_ROW, icons)
    for (const [path, name] of Object.entries(icons)) await expectIcon(card(page, path), name)
  })

  test('folders of a pull request are open until they are closed', async ({ page }) => {
    await page.goto(`${REPO}/pullrequest/29?_a=files`)
    const folder = row(page, TREE_ROW, '/out')
    await expectIcon(stockIcon(folder), 'folder-dist-open')
    await folder.locator('.bolt-tree-expand-button').click()
    await expectIcon(stockIcon(folder), 'folder-dist')
  })

  test('a commit shows them too', async ({ page }) => {
    await page.goto(COMMIT)
    await expectIcons(page, FILE_ROW, { '/out': 'folder-dist-open', '/out/fonts': 'folder-font-open' })
    await expectIcon(card(page, '/out/fonts/OpenSans-Bold-webfont.eot'), 'font')
  })

  test('a comparison of two branches shows them too', async ({ page }) => {
    await page.goto(`${REPO}/branchCompare?baseVersion=GBdevelopment&targetVersion=GBmaster&_a=files`)
    await expectIcons(page, FILE_ROW, { '/.idea': 'folder-intellij-open_light', '/.idea/misc.xml': 'xml' })
    await expectIcon(card(page, '/__test__/app.test.js'), 'test-js')
  })
})

test('our Repository tree shows them, in the version that fits the theme', async ({ context, page }) => {
  const paths = ['/src/stats.spec.ts', '/src/Order.cs', '/.vscode/settings.json', '/pnpm-lock.yaml']
  await mockJson(context, /\/items\?recursionLevel=Full/, { value: paths.map((path) => ({ path })) })
  await page.goto(`${LIVE.repo}/pullrequest/${LIVE.prId}?_a=files`)
  await page.getByRole('button', { name: 'Repository', exact: true }).click()
  await expectIcon(repoFile(page, '.vscode'), 'folder-vscode')
  await expectIcon(repoFile(page, 'src'), 'folder-src')
  await page.getByRole('treeitem', { name: 'src', exact: true }).click()
  await expectIcon(repoFile(page, 'src'), 'folder-src-open')
  await expectIcon(repoFile(page, 'stats.spec.ts'), 'test-ts')
  await expectIcon(repoFile(page, 'Order.cs'), 'csharp')

  await expectIcon(repoFile(page, 'pnpm-lock.yaml'), 'pnpm_light')
  await useDarkTheme(page)
  await expectIcon(repoFile(page, 'pnpm-lock.yaml'), 'pnpm')
  await expectIcon(repoFile(page, 'Order.cs'), 'csharp')
})
