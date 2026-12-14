import { expect, test } from 'vitest'
import { buildTree, foldersAbove, visibleRows } from './fileTree'

const show = (paths: string[], expanded: string[] = []) =>
  visibleRows(buildTree(paths), new Set(expanded)).map(({ node, depth }) => '  '.repeat(depth) + node.name + (node.children ? '/' : ''))

test('folders come first, then files, both by name without regard to case', () => {
  expect(show(['/b.ts', '/A.ts', '/src/x.ts', '/Docs/y.md'])).toEqual(['Docs/', 'src/', 'A.ts', 'b.ts'])
})

test('a collapsed folder hides what is in it', () => {
  const paths = ['/src/app/a.ts', '/src/b.ts']
  expect(show(paths)).toEqual(['src/'])
  expect(show(paths, ['/src'])).toEqual(['src/', '  app/', '  b.ts'])
  expect(show(paths, ['/src', '/src/app'])).toEqual(['src/', '  app/', '    a.ts', '  b.ts'])
})

test('a chain of folders with nothing else in them is one row', () => {
  expect(show(['/src/main/java/App.java', '/README.md'], ['/src/main/java'])).toEqual(['src/main/java/', '  App.java', 'README.md'])
})

test('expanding every folder above a file shows it, joined folders included', () => {
  const path = '/src/main/java/deep/App.java'
  expect(show([path, '/src/main/java/x.txt'], foldersAbove(path))).toContain('    App.java')
  expect(foldersAbove(path)).toEqual(['/src', '/src/main', '/src/main/java', '/src/main/java/deep'])
  expect(foldersAbove('/README.md')).toEqual([])
})
