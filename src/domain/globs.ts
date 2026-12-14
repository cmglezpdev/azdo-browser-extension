export const DEFAULT_TEST_GLOBS = [
  '**/*.test.*',
  '**/*.spec.*',
  '**/__tests__/**',
  '**/__snapshots__/**',
  '**/*Test.cs',
  '**/*Tests.cs',
  '**/*.Test/**',
  '**/*.Tests/**',
  '**/test/**',
  '**/tests/**',
]

/** Supports `*`, `**` and `?`. Case-insensitive, because paths in .NET repos vary in case. */
export function matchesAny(globs: string[]): (path: string) => boolean {
  const patterns = globs.filter((glob) => glob.trim()).map((glob) => globToRegExp(glob.trim()))
  return (path) => patterns.some((pattern) => pattern.test(path.replace(/^\//, '')))
}

const globToRegExp = (glob: string) =>
  new RegExp(
    `^${glob
      .replace(/^\//, '')
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\*\/|\*\*|\*|\?/g, (token) => ({ '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' })[token]!)}$`,
    'i',
  )
