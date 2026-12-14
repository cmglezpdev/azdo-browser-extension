import { expect, test } from 'vitest'
import { createFileSearch } from './fileSearch'

const paths = (files: string[], query: string) => createFileSearch(files)(query, 100).matches.map((match) => match.path)

const marked = (file: string, query: string) => {
  const [match] = createFileSearch([file])(query, 1).matches
  return [...file].map((letter, at) => (match!.positions.includes(at) ? `[${letter}]` : letter)).join('').replaceAll('][', '')
}

test('a match in the file name ranks above a match in the folders', () => {
  expect(paths(['/user/settings/index.ts', '/src/deep/down/there/user-form.ts'], 'user')).toEqual([
    '/src/deep/down/there/user-form.ts',
    '/user/settings/index.ts',
  ])
})

test('the closest file name wins, then the shortest path', () => {
  expect(paths(['/a/user-service.ts', '/a/b/user.ts', '/a/superuser.ts', '/user.ts'], 'user')).toEqual([
    '/user.ts',
    '/a/b/user.ts',
    '/a/user-service.ts',
    '/a/superuser.ts',
  ])
})

test('letters may be apart, and the starts of words win', () => {
  expect(paths(['/src/approval.ts', '/src/PullRequestForm.tsx', '/src/other.ts'], 'prf')).toEqual(['/src/PullRequestForm.tsx'])
  expect(marked('/src/PullRequestForm.tsx', 'prf')).toBe('/src/[P]ull[R]equest[F]orm.tsx')
  expect(marked('/src/sub/submit-button.ts', 'button')).toBe('/src/sub/submit-[button].ts')
})

test('a query can name folders, with a slash or with another word', () => {
  const files = ['/src/app/route.ts', '/src/api/route.ts', '/lib/app.ts']
  expect(paths(files, 'api/rou')).toEqual(['/src/api/route.ts'])
  expect(paths(files, 'route api')).toEqual(['/src/api/route.ts'])
  expect(paths(files, 'src\\app')).toEqual(['/src/app/route.ts'])
})

test('nothing typed and nothing found both give no matches', () => {
  expect(paths(['/a.ts'], '  ')).toEqual([])
  expect(paths(['/a.ts'], 'zzz')).toEqual([])
})

test('the total counts matches past the limit', () => {
  const result = createFileSearch(['/a1.ts', '/a2.ts', '/a3.ts'])('a', 2)
  expect(result.matches).toHaveLength(2)
  expect(result.total).toBe(3)
})
