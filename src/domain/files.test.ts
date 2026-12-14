import { expect, test } from 'vitest'
import { DEFAULT_TEST_GLOBS, matchesAny } from './globs'
import { classifyFiles } from './ownership'

test.each([
  ['/src/Katana.Tests/Careplans/DeleteActionTests.cs', true],
  ['/src/ClientApp/src/hooks/useThing.test.tsx', true],
  ['/src/ClientApp/src/__snapshots__/a.snap', true],
  ['/tests/run.sh', true],
  ['/src/Services/UpdateAction.cs', false],
  ['/src/Services/LatestAction.cs', false],
  ['/src/Services/ContestService.cs', false],
])('default test patterns: %s is a test file: %s', (path, expected) => {
  expect(matchesAny(DEFAULT_TEST_GLOBS)(path)).toBe(expected)
})

test('splits changed files into mine, theirs and mixed', () => {
  const files = new Map([['/mine.cs', 'a'], ['/theirs.cs', 'b'], ['/mixed.cs', 'c'], ['/deleted.cs', null]])
  const core = new Map([['/theirs.cs', 'b'], ['/mixed.cs', 'older'], ['/deleted.cs', null]])
  expect([...classifyFiles(files, [{ prId: 9, files: core }])]).toEqual([
    ['/mine.cs', { kind: 'mine' }],
    ['/theirs.cs', { kind: 'theirs', prIds: [9] }],
    ['/mixed.cs', { kind: 'mixed', prIds: [9] }],
    ['/deleted.cs', { kind: 'theirs', prIds: [9] }],
  ])
})
