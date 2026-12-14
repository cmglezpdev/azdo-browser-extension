import type { Dependency, Stack } from '@/domain/stack'

/** The PRs that `prId` builds on itself. A PR that another dependency already builds on is left out. */
export function directDependencies({ dependencies }: Pick<Stack, 'dependencies'>, prId: number): Dependency[] {
  const all = dependencies.get(prId) ?? []
  const reaches = (from: number, to: number, seen = new Set<number>()): boolean => {
    if (seen.has(from)) return false
    seen.add(from)
    return (dependencies.get(from) ?? []).some((next) => next.prId === to || reaches(next.prId, to, seen))
  }
  // Two PRs merged into each other reach one another, and dropping both would hide the stack.
  return all.filter(({ prId: one }) => !all.some(({ prId: other }) => other !== one && reaches(other, one) && !reaches(one, other)))
}
