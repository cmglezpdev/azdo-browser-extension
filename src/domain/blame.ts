import { diffArrays } from 'diff'

/** `count` lines that are the same in both files, from `parentLine` in the older one and `line` in the newer one. */
export interface UnchangedBlock {
  parentLine: number
  line: number
  count: number
}

export interface ParentFile {
  blobId: string | null
  unchanged: UnchangedBlock[]
}

export interface Revision {
  commitId: string
  blobId: string
  parents: ParentFile[]
}

export const EVERY_LINE: UnchangedBlock[] = [{ parentLine: 1, line: 1, count: Infinity }]

/** Part of a file's history, newest first. */
export interface HistoryPart {
  revisions: Revision[]
  /** Set when these revisions are from the path the file had before a move. It is the file just before that move. */
  movedFrom?: ParentFile
  /** The first commit at this path is the last revision here, and nobody has looked yet whether it moved the file. */
  mayBeMoved: boolean
}

const NOT_READ: ParentFile = { blobId: 'not read', unchanged: EVERY_LINE }

/** One history out of its parts, in order. It carries on through moves, which the commits at one path do not. */
export function joinHistory(parts: HistoryPart[]): Revision[] {
  const joined: Revision[] = []
  const startFrom = (parent: ParentFile) => {
    const first = joined.pop()
    if (first) joined.push({ ...first, parents: [parent] })
  }
  for (const { revisions, movedFrom } of parts) {
    if (movedFrom) startFrom(movedFrom)
    joined.push(...revisions)
  }
  if (parts.at(-1)?.mayBeMoved) startFrom(NOT_READ)
  return joined
}

export function unchangedBlocks(older: string, newer: string): UnchangedBlock[] {
  const lines = (text: string) => text.split(/\r?\n/)
  const blocks: UnchangedBlock[] = []
  let parentLine = 1
  let line = 1
  for (const { added, removed, count } of diffArrays(lines(older), lines(newer))) {
    if (!added && !removed) blocks.push({ parentLine, line, count })
    if (!added) parentLine += count
    if (!removed) line += count
  }
  return blocks
}

export interface Blame {
  /** Commit id per line. Index 0 is line 1. */
  lines: string[]
  /** True when some lines reached the end of the given history and may be older. */
  incomplete: boolean
}

export interface Origin {
  commitId: string
  /** False when the line is older than the given history. `commitId` is then the oldest commit known to have it. */
  settled: boolean
}

export function computeBlame(revisions: Revision[], lineCount: number): Blame {
  const origins = traceLines(revisions, lineCount)
  return { lines: origins.map((origin) => origin.commitId), incomplete: origins.some((origin) => !origin.settled) }
}

/** Consecutive lines that travel together. `final` is where they end up in the newest file, counted from 0. */
interface Run {
  final: number
  line: number
  count: number
}

/** Walks the file's history, newest first, until each line reaches the commit that wrote it. Index 0 is line 1. */
export function traceLines(revisions: Revision[], lineCount: number): Origin[] {
  const origins = new Array<Origin>(lineCount)
  const settle = (run: Run, origin: Origin) => origins.fill(origin, run.final, run.final + run.count)
  const positions = new Map<string, number[]>()
  for (const [index, { blobId }] of revisions.entries()) {
    const known = positions.get(blobId)
    if (known) known.push(index)
    else positions.set(blobId, [index])
  }
  const pending = new Map<number, Run[]>([[0, [{ final: 0, line: 1, count: lineCount }]]])
  for (const [index, { commitId, parents }] of revisions.entries()) {
    let runs = pending.get(index)
    if (!runs) continue
    pending.delete(index)
    for (const { blobId, unchanged } of parents) {
      if (blobId === null) continue
      const { kept, rest } = splitRuns(runs, unchanged)
      runs = rest
      if (kept.length === 0) continue
      const next = positions.get(blobId)?.find((position) => position > index)
      if (next === undefined) {
        for (const run of kept) settle(run, { commitId, settled: false })
        continue
      }
      const waiting = pending.get(next)
      if (waiting) for (const run of kept) waiting.push(run)
      else pending.set(next, kept)
    }
    for (const run of runs) settle(run, { commitId, settled: true })
  }
  return origins
}

/** `kept` are the lines the parent already had, numbered as in the parent. `rest` are the others. */
function splitRuns(runs: Run[], unchanged: UnchangedBlock[]): { kept: Run[]; rest: Run[] } {
  const kept: Run[] = []
  const rest: Run[] = []
  for (const run of runs) {
    const end = run.line + run.count
    let line = run.line
    for (let at = firstBlockEndingAfter(unchanged, line); line < end; at++) {
      const block = unchanged[at]
      const start = Math.min(block?.line ?? end, end)
      if (start > line) rest.push({ final: run.final + (line - run.line), line, count: start - line })
      if (!block || start === end) break
      const from = Math.max(line, start)
      const to = Math.min(end, block.line + block.count)
      kept.push({ final: run.final + (from - run.line), line: block.parentLine + (from - block.line), count: to - from })
      line = to
    }
  }
  return { kept, rest }
}

function firstBlockEndingAfter(blocks: UnchangedBlock[], line: number): number {
  let low = 0
  let high = blocks.length
  while (low < high) {
    const middle = (low + high) >> 1
    const block = blocks[middle]!
    if (block.line + block.count > line) high = middle
    else low = middle + 1
  }
  return low
}
