/** A row of the overview's feed, such as a comment thread or a push. */
export interface FeedRow {
  /** Null when the row is not a comment thread. */
  threadId: number | null
  resolved: boolean
}

/**
 * The resolved threads, with neighbours together in one run. When the feed has nothing else, as under the
 * native filter for resolved comments, each is a run of its own: one closed bar would hide them all.
 */
export function resolvedRuns<R extends FeedRow>(rows: R[]): R[][] {
  // The box to add a comment is the first row, and it is there under every filter.
  const feed = rows[0]?.threadId === null ? rows.slice(1) : rows
  if (feed.every((row) => row.resolved)) return feed.map((row) => [row])
  const runs: R[][] = []
  feed.forEach((row, index) => {
    if (!row.resolved) return
    if (feed[index - 1]?.resolved) runs.at(-1)!.push(row)
    else runs.push([row])
  })
  return runs
}
