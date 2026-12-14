export interface Fiber {
  return: Fiber | null
  stateNode: unknown
  memoizedProps: Record<string, unknown> | null
}

/** The page's React components around `element`, innermost first. */
export function* fibers(element: Element, maxDepth = 30): Generator<Fiber> {
  const key = Object.keys(element).find((name) => name.startsWith('__reactFiber$'))
  let fiber = key ? ((element as unknown as Record<string, Fiber>)[key] ?? null) : null
  for (let depth = 0; fiber && depth < maxDepth; depth++, fiber = fiber.return) yield fiber
}
