import theme from 'material-icon-theme/dist/material-icons.json'
import { expect, test } from 'vitest'
import { fileIcon, lightIcon } from './fileIcon'

test.each([
  ['/src/Orders/Order.cs', 'csharp'],
  ['/src/Orders/Orders.csproj', 'visualstudio'],
  ['/data/orders.csv', 'table'],
  ['/data/orders.xlsx', 'table'],
  ['/web/package.json', 'nodejs'],
  ['/.gitignore', 'git'],
  ['/web/stats.spec.ts', 'test-ts'],
  ['/LICENSE', 'license'],
  ['/notes.unknown', 'file'],
  ['/noextension', 'file'],
])('file %s has the icon %s', (path, icon) => {
  expect(fileIcon(path, 'file')).toBe(icon)
})

test.each([
  ['/src', 'folder-src'],
  ['/web/tests', 'folder-test'],
  ['/.vscode', 'folder-vscode'],
  ['/docs', 'folder-docs'],
  ['/Orders', 'folder'],
])('folder %s has the icon %s, closed and open', (path, icon) => {
  expect(fileIcon(path, 'folder')).toBe(icon)
  expect(fileIcon(path, 'open-folder')).toBe(`${icon}-open`)
})

test('a name wins over an extension, and the longest extension wins', () => {
  expect(fileIcon('/data.json', 'file')).toBe('json')
  expect(fileIcon('/tsconfig.json', 'file')).toBe('tsconfig')
  expect(fileIcon('/a.ts', 'file')).toBe('typescript')
  expect(fileIcon('/a.test.ts', 'file')).toBe('test-ts')
  expect(fileIcon('/a.b.test.ts', 'file')).toBe('test-ts')
})

test('a name together with its folder wins over the name alone', () => {
  expect(fileIcon('/deep/workflows', 'folder')).not.toBe('folder-gh-workflows')
  expect(fileIcon('/deep/.github/workflows', 'folder')).toBe('folder-gh-workflows')
  expect(fileIcon('/.github/FUNDING.yml', 'file')).toBe('github-sponsors')
  expect(fileIcon('/FUNDING.yml', 'file')).toBe('yaml')
})

test('letter case does not matter, for paths and for the keys of the theme', () => {
  expect(fileIcon('/README.MD', 'file')).toBe('readme')
  expect(fileIcon('/Program.CS', 'file')).toBe('csharp')
  expect(fileIcon('/Tests', 'folder')).toBe('folder-test')
  expect(fileIcon('/META-INF', 'folder')).toBe('folder-config')
  expect(fileIcon('/XamlStyler.json', 'file')).toBe('xaml')
})

test('names that every object inherits are plain files and folders', () => {
  for (const name of ['constructor', '__proto__', 'toString']) {
    expect(fileIcon(`/${name}`, 'file')).toBe('file')
    expect(fileIcon(`/a.${name}`, 'file')).toBe('file')
    expect(fileIcon(`/${name}`, 'folder')).toBe('folder')
  }
})

test('only some icons have another version for light backgrounds', () => {
  expect(lightIcon(fileIcon('/pnpm-lock.yaml', 'file'))).toBe('pnpm_light')
  expect(lightIcon(fileIcon('/.idea', 'open-folder'))).toBe('folder-intellij-open_light')
  expect(lightIcon('typescript')).toBe('typescript')
})

test('the theme has every icon that the lookup can name', () => {
  const files = [...Object.keys(theme.fileNames), ...Object.keys(theme.fileExtensions).map((extension) => `a.${extension}`), 'other']
  const folders = [...Object.keys(theme.folderNames), 'other']
  const icons = [
    ...files.map((name) => fileIcon(`/${name}`, 'file')),
    ...folders.flatMap((name) => [fileIcon(`/${name}`, 'folder'), fileIcon(`/${name}`, 'open-folder')]),
  ]
  const missing = icons.flatMap((icon) => [icon, lightIcon(icon)]).filter((icon) => !Object.hasOwn(theme.iconDefinitions, icon))
  expect(missing).toEqual([])
})
