export interface Revision {
  commitId: string
  blobId: string
  parents: { blobId: string | null; unchanged: { parentLine: number; line: number; count: number }[] }[]
}

export interface Blame {
  /** Commit id per line. Index 0 is line 1. */
  lines: string[]
  /** True when some lines reached the end of the given history and may be older. */
  incomplete: boolean
}

/** Walks the file's history, newest first, until each line reaches the commit that wrote it. */
export function computeBlame(revisions: Revision[], lineCount: number): Blame {
  const lines = Array.from({ length: lineCount }, () => '')
  let incomplete = false
  const pending = new Map<number, { final: number; line: number }[]>()
  pending.set(0, Array.from({ length: lineCount }, (_, index) => ({ final: index, line: index + 1 })))
  for (const [index, revision] of revisions.entries()) {
    for (const { final, line } of pending.get(index) ?? []) {
      const origin = findUnchanged(revision, line)
      if (!origin) {
        lines[final] = revision.commitId
        continue
      }
      const next = revisions.findIndex((older, at) => at > index && older.blobId === origin.blobId)
      if (next === -1) {
        lines[final] = revision.commitId
        incomplete = true
        continue
      }
      pending.set(next, [...(pending.get(next) ?? []), { final, line: origin.line }])
    }
  }
  return { lines, incomplete }
}

function findUnchanged(revision: Revision, line: number): { blobId: string; line: number } | null {
  for (const parent of revision.parents) {
    if (parent.blobId === null) continue
    const block = parent.unchanged.find((candidate) => line >= candidate.line && line < candidate.line + candidate.count)
    if (block) return { blobId: parent.blobId, line: block.parentLine + (line - block.line) }
  }
  return null
}
