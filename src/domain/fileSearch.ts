export interface FileMatch {
  path: string
  /** Where the typed letters are in `path`. */
  positions: number[]
}

export interface FileSearchResult {
  /** The best matches, best first. */
  matches: FileMatch[]
  total: number
}

const IN_NAME = 10_000
const AFTER_SLASH = 8
const AFTER_SEPARATOR = 6
const CAMEL_HUMP = 5
const CONSECUTIVE = 7
const IMPOSSIBLE = -1e9

interface Entry {
  path: string
  lower: string
  nameStart: number
}

/** Fuzzy path search in the style of VS Code's Ctrl+P. Words split by spaces must all match, in any order. */
export function createFileSearch(paths: readonly string[]): (query: string, limit: number) => FileSearchResult {
  const entries = paths.map((path): Entry => ({ path, lower: path.toLowerCase(), nameStart: path.lastIndexOf('/') + 1 }))
  return (query, limit) => {
    const words = query.toLowerCase().replaceAll('\\', '/').split(/\s+/).filter(Boolean)
    if (words.length === 0) return { matches: [], total: 0 }
    const found: { entry: Entry; score: number }[] = []
    for (const entry of entries) {
      const score = scoreEntry(entry, words)
      if (score !== null) found.push({ entry, score })
    }
    found.sort(
      (a, b) => b.score - a.score || a.entry.path.length - b.entry.path.length || (a.entry.path < b.entry.path ? -1 : 1),
    )
    const matches = found.slice(0, limit).map(({ entry }) => ({ path: entry.path, positions: positionsIn(entry, words) }))
    return { matches, total: found.length }
  }
}

function scoreEntry(entry: Entry, words: string[]): number | null {
  let total = 0
  for (const word of words) {
    const from = matchStart(entry, word)
    if (from === null) return null
    const length = entry.path.length - from
    total += align(entry, from, word) - length / 10 + (from === entry.nameStart ? IN_NAME : 0)
  }
  return total
}

const positionsIn = (entry: Entry, words: string[]) => [
  ...new Set(
    words.flatMap((word) => {
      const from = matchStart(entry, word)!
      align(entry, from, word)
      return trace(entry, from, word)
    }),
  ),
].sort((a, b) => a - b)

/** Where the part of the path to match begins: the file name when it has every letter, else the whole path. */
function matchStart({ lower, nameStart }: Entry, word: string): number | null {
  if (hasLetters(lower, nameStart, word)) return nameStart
  return hasLetters(lower, 0, word) ? 0 : null
}

function hasLetters(text: string, from: number, word: string): boolean {
  let at = from - 1
  for (let i = 0; i < word.length; i++) {
    at = text.indexOf(word[i]!, at + 1)
    if (at === -1) return false
  }
  return true
}

/** `cells[i * width + j]` is the best score with letter `i` of the word at `from + j`. Reused, because a search fills it thousands of times. */
let cells = new Float64Array(4096)

function align({ path, lower }: Entry, from: number, word: string): number {
  const width = lower.length - from
  if (cells.length < width * word.length) cells = new Float64Array(width * word.length * 2)
  let best = IMPOSSIBLE
  for (let i = 0; i < word.length; i++) {
    const letter = word.charCodeAt(i)
    const row = i * width
    let before = i === 0 ? 0 : IMPOSSIBLE
    best = IMPOSSIBLE
    for (let j = 0; j < width; j++) {
      const previous = i > 0 && j > 0 ? cells[row - width + j - 1]! : IMPOSSIBLE
      if (previous > before) before = previous
      let score = IMPOSSIBLE
      if (lower.charCodeAt(from + j) === letter) {
        score = Math.max(before, previous + CONSECUTIVE) + startBonus(path, from + j)
        if (score > best) best = score
      }
      cells[row + j] = score
    }
  }
  return best
}

/** Reads the positions back from the cells that `align` just filled. */
function trace({ path, lower }: Entry, from: number, word: string): number[] {
  const width = lower.length - from
  const positions: number[] = []
  let end = width
  for (let i = word.length - 1; i >= 0; i--) {
    const row = i * width
    const next = positions[0]
    let at = -1
    if (next !== undefined) {
      const adjacent = next - from - 1
      const wanted = cells[row + width + adjacent + 1]! - startBonus(path, next) - CONSECUTIVE
      if (adjacent >= 0 && cells[row + adjacent] === wanted) at = adjacent
    }
    if (at === -1) {
      at = 0
      for (let j = 1; j < end; j++) if (cells[row + j]! > cells[row + at]!) at = j
    }
    positions.unshift(from + at)
    end = at
  }
  return positions
}

function startBonus(path: string, at: number): number {
  if (at === 0) return AFTER_SLASH
  const before = path[at - 1]!
  if (before === '/') return AFTER_SLASH
  if ('.-_ '.includes(before)) return AFTER_SEPARATOR
  const letter = path[at]!
  return letter >= 'A' && letter <= 'Z' && before >= 'a' && before <= 'z' ? CAMEL_HUMP : 0
}
