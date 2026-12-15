export interface PrCommits {
  id: number
  sourceRef: string
  targetRef: string
  head: string
  /** Every commit the PR would bring into its target. */
  commits: ReadonlySet<string>
  /** The branch's own line of history, newest first. Merged-in branches are not on it. */
  firstParent: readonly string[]
}

export interface Dependency {
  prId: number
  /** 'target': this PR targets the other PR's branch. 'contains': the other PR's commits are inside this one. */
  via: 'target' | 'contains'
  commits: string[]
  /** Commits the other PR has now that this one has not picked up. */
  behind: number
}

export interface Stack {
  dependencies: ReadonlyMap<number, Dependency[]>
  ownerOf: ReadonlyMap<string, number>
}

export function buildStack(prs: PrCommits[]): Stack {
  const byId = new Map(prs.map((pr) => [pr.id, pr]))
  const ownerOf = ownCommits(prs)
  const dependencies = new Map<number, Dependency[]>()
  for (const pr of prs) {
    const contained = new Map<number, string[]>()
    for (const commit of pr.commits) {
      const owner = ownerOf.get(commit)
      if (owner === undefined || owner === pr.id) continue
      contained.set(owner, [...(contained.get(owner) ?? []), commit])
    }
    const found: Dependency[] = [...contained].map(([prId, commits]) => ({
      prId,
      via: 'contains',
      commits,
      behind: [...byId.get(prId)!.commits].filter((commit) => !pr.commits.has(commit)).length,
    }))
    const base = prs.find((other) => other.id !== pr.id && other.sourceRef === pr.targetRef)
    if (base && !contained.has(base.id)) found.push({ prId: base.id, via: 'target', commits: [], behind: 0 })
    dependencies.set(pr.id, found)
  }
  return { dependencies, ownerOf }
}

function ownCommits(prs: PrCommits[]): Map<string, number> {
  const onBranch = new Map<string, PrCommits[]>()
  const anywhere = new Map<string, PrCommits[]>()
  const add = (map: Map<string, PrCommits[]>, commit: string, pr: PrCommits) => {
    const list = map.get(commit)
    if (list) list.push(pr)
    else map.set(commit, [pr])
  }
  for (const pr of prs) {
    for (const commit of pr.commits) add(anywhere, commit, pr)
    for (const commit of pr.firstParent) if (pr.commits.has(commit)) add(onBranch, commit, pr)
  }
  return new Map([...anywhere].map(([commit, holders]) => [commit, innermost(onBranch.get(commit) ?? holders).id]))
}

/** The PR that the other holders are built on. The oldest PR wins when neither is built on the other. */
function innermost(holders: PrCommits[]): PrCommits {
  const inner = holders.filter((pr) => !holders.some((other) => other.id !== pr.id && builtOn(pr, other)))
  return (inner.length > 0 ? inner : holders).reduce((oldest, pr) => (pr.id < oldest.id ? pr : oldest))
}

/** `pr` holds the other's head, or merged its branch in. The head alone misses a branch merged in before it gained commits. */
function builtOn(pr: PrCommits, other: PrCommits): boolean {
  if (other.head === pr.head) return false
  if (pr.commits.has(other.head)) return true
  const own = new Set(pr.firstParent)
  return other.firstParent.some((commit) => !own.has(commit) && pr.commits.has(commit))
}

/** Every PR connected to `prId`, dependencies first: the order in which to merge them. */
export function mergeOrder(stack: Stack, prId: number): number[] {
  const order: number[] = []
  const seen = new Set<number>()
  const visit = (id: number) => {
    if (seen.has(id)) return
    seen.add(id)
    for (const dependency of stack.dependencies.get(id) ?? []) visit(dependency.prId)
    order.push(id)
  }
  visit(prId)
  for (let grew = true; grew; ) {
    grew = false
    for (const [id, dependencies] of stack.dependencies) {
      if (!seen.has(id) && dependencies.some((dependency) => seen.has(dependency.prId))) {
        visit(id)
        grew = true
      }
    }
  }
  return order
}

/** The PRs to merge before `prId` and the PRs that build on it, each in merge order. A PR tied only through a shared base is in neither. */
export function around(stack: Stack, prId: number): { before: number[]; after: number[] } {
  const reachable = (from: number, next: (id: number) => number[]) => {
    const found = new Set<number>()
    const walk = (id: number) => {
      for (const other of next(id)) {
        if (other === prId || found.has(other)) continue
        found.add(other)
        walk(other)
      }
    }
    walk(from)
    return found
  }
  const below = reachable(prId, (id) => (stack.dependencies.get(id) ?? []).map((dependency) => dependency.prId))
  const builtOnBy = (id: number) => [...stack.dependencies].filter(([, dependencies]) => dependencies.some((d) => d.prId === id)).map(([other]) => other)
  const above = reachable(prId, builtOnBy)
  const order = mergeOrder(stack, prId)
  return { before: order.filter((id) => below.has(id) && !above.has(id)), after: order.filter((id) => above.has(id) && !below.has(id)) }
}
