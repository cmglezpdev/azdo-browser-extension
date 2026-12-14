import type { FileMap } from './model'

/** Who a changed file belongs to: this PR, other PRs merged into it, or both. */
export type FileOwner = { kind: 'mine' } | { kind: 'theirs' | 'mixed'; prIds: number[] }

export function classifyFiles(files: FileMap, dependencies: { prId: number; files: FileMap }[]): Map<string, FileOwner> {
  const owners = new Map<string, FileOwner>()
  for (const [path, blob] of files) {
    const touching = dependencies.filter((dependency) => dependency.files.has(path))
    const prIds = touching.map((dependency) => dependency.prId)
    if (touching.length === 0) owners.set(path, { kind: 'mine' })
    else owners.set(path, { kind: touching.some((d) => d.files.get(path) === blob) ? 'theirs' : 'mixed', prIds })
  }
  return owners
}
