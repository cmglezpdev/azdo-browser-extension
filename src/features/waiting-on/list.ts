import { parseRoute, prUrl } from '@/app/route'
import type { PullRequest, RepoRef, Thread } from '@/domain/model'

export interface PrLink {
  /** `orgUrl` is always `https://dev.azure.com/<organization>`. */
  repoRef: RepoRef
  prId: number
}

const orgUrlOf = (org: string) => `https://dev.azure.com/${org}`

export function orgOf(orgUrl: string): string {
  const { hostname, pathname } = new URL(orgUrl)
  return hostname === 'dev.azure.com' ? pathname.slice(1) : hostname.split('.')[0]!
}

export const toLink = (repoRef: RepoRef, prId: number): PrLink => ({ repoRef: { ...repoRef, orgUrl: orgUrlOf(orgOf(repoRef.orgUrl)) }, prId })

/** Pull request ids are unique in an organization. */
export const linkKey = ({ repoRef, prId }: PrLink) => `${orgOf(repoRef.orgUrl).toLowerCase()}/${prId}`

/**
 * The repository of `link`, at the address to read and open it from a page of `pageOrgUrl`. `dev.azure.com` holds
 * one sign-in for all organizations, so opening another one there ends this one's. `visualstudio.com` holds one each.
 */
export function repoRefFrom(pageOrgUrl: string, { repoRef }: PrLink): RepoRef {
  const org = orgOf(repoRef.orgUrl).toLowerCase()
  return { ...repoRef, orgUrl: org === orgOf(pageOrgUrl).toLowerCase() ? pageOrgUrl : `https://${org}.visualstudio.com` }
}

// A name can hold a raw space, because the address bar shows one.
const PR_URL = /https?:\/\/(?:dev\.azure\.com\/[\w-]+|[\w-]+\.visualstudio\.com)(?:\/[^/?#:"<>|[\]\r\n]+){0,2}\/_git\/[^/?#:"<>|[\]\r\n]+\/pullrequest\/\d+\b/gi

function parseLink(url: string): PrLink[] {
  try {
    const route = parseRoute(url)
    return route.kind === 'pr' ? [toLink(route.repoRef, route.prId)] : []
  } catch {
    // A broken escape such as `%zz`, in text that anybody can write.
    return []
  }
}

export function findLinks(text: string): PrLink[] {
  const links = [...text.matchAll(PR_URL)].flatMap(([url]) => parseLink(url))
  const keys = links.map(linkKey)
  return links.filter((_, index) => keys.indexOf(keys[index]!) === index)
}

export function parseInput(text: string, repoRef: RepoRef): PrLink | null {
  const id = /^!?(\d+)$/.exec(text.trim())?.[1]
  return id ? toLink(repoRef, Number(id)) : (findLinks(text)[0] ?? null)
}

const MARKER = '<!-- azx:waiting-on -->'
const NOTHING = 'Nothing right now.'

interface Entry {
  link: PrLink
  /** A crossed out entry keeps a pull request out of the list while the description or a comment still links to it. */
  crossedOut: boolean
}

function entryOf(line: string): Entry | undefined {
  const bullet = /^\s*[-*+]\s+(~~)?/.exec(line)
  const link = bullet ? findLinks(line)[0] : undefined
  return link && { link, crossedOut: bullet![1] !== undefined }
}

const isEntryOf = (line: string, link: PrLink) => {
  const entry = entryOf(line)
  return entry !== undefined && linkKey(entry.link) === linkKey(link)
}

const crossOutLine = (line: string) => (entryOf(line)!.crossedOut ? line : line.replace(/^(\s*[-*+]\s+)(.*\S)/, '$1~~$2~~'))
const restoreLine = (line: string) => (entryOf(line)!.crossedOut ? line.replace(/^(\s*[-*+]\s+)~~(.*?)~~/, '$1$2') : line)

export interface OwnList {
  threadId: number
  commentId: number
  text: string
}

const isList = (thread: Thread) => thread.comments[0].text.includes(MARKER)

/** One person has one list, or two after adding on two computers at the same moment. */
export const ownLists = (threads: Thread[], meId: string): OwnList[] =>
  threads
    .filter((thread) => isList(thread) && thread.comments[0].author.id === meId)
    .map(({ id, comments: [{ id: commentId, text }] }) => ({ threadId: id, commentId, text }))

/** The pull requests that its author links to, in the description or in a comment. */
function findLinked(pr: PullRequest, threads: Thread[]): PrLink[] {
  const comments = threads.filter((thread) => !isList(thread)).flatMap((thread) => thread.comments)
  const texts = [pr.description, ...comments.filter(({ author }) => author.id === pr.author.id).map(({ text }) => text)]
  const self = linkKey(toLink(pr.repoRef, pr.id))
  return findLinks(texts.join('\n')).filter((link) => linkKey(link) !== self)
}

export interface ListEntry {
  link: PrLink
  /** True when the author links to it, so that taking its line away is not enough to remove it. */
  linked: boolean
  /** False when it is in the comment of somebody else. Azure DevOps lets only the author edit a comment. */
  removable: boolean
}

export function readList(pr: PullRequest, threads: Thread[], meId: string | null): ListEntry[] {
  const linked = new Map(findLinked(pr, threads).map((link) => [linkKey(link), link]))
  const entries = new Map<string, ListEntry>()
  const crossedOut = new Set<string>()
  for (const [{ author, text }] of threads.filter(isList).map((thread) => thread.comments)) {
    for (const line of text.split('\n')) {
      const entry = entryOf(line)
      if (!entry) continue
      const key = linkKey(entry.link)
      if (entry.crossedOut) crossedOut.add(key)
      else entries.set(key, { link: entry.link, linked: linked.has(key), removable: entries.get(key)?.removable || author.id === meId })
    }
  }
  for (const [key, link] of linked) {
    if (!entries.has(key) && !crossedOut.has(key)) entries.set(key, { link, linked: true, removable: true })
  }
  return [...entries.values()]
}

export const hasLink = (text: string, link: PrLink) => text.split('\n').some((line) => isEntryOf(line, link) && !entryOf(line)!.crossedOut)

const toLine = ({ repoRef, prId }: PrLink) => `- [${repoRef.repo} !${prId}](${prUrl(repoRef, prId)})`

/** Changes the line of `link` with `change`, or puts in a new line with that change. */
function editLine(text: string | null, link: PrLink, change: (line: string) => string): string {
  const added = change(toLine(link))
  if (text === null) return ['**Waiting on**', '', added, '', MARKER].join('\n')
  const lines = text.split('\n')
  if (lines.some((line) => isEntryOf(line, link))) return lines.map((line) => (isEntryOf(line, link) ? change(line) : line)).join('\n')
  const last = lines.findLastIndex(entryOf)
  const nothing = lines.findIndex((line) => line.trim() === NOTHING)
  if (last >= 0) {
    // A note can go on in the indented lines under its entry.
    let at = last + 1
    while (/^\s+\S/.test(lines[at] ?? '')) at++
    lines.splice(at, 0, added)
  } else if (nothing >= 0) {
    lines[nothing] = added
  } else {
    lines.splice(lines.findIndex((line) => line.includes(MARKER)), 0, '', added, '')
  }
  return lines.join('\n')
}

export const addLink = (text: string | null, link: PrLink) => editLine(text, link, restoreLine)

export const crossOutLink = (text: string | null, link: PrLink) => editLine(text, link, crossOutLine)

export function removeLink(text: string, link: PrLink): string {
  if (!hasLink(text, link)) return text
  const lines = text.split('\n')
  const kept = lines.filter((line) => !isEntryOf(line, link))
  if (!kept.some(entryOf)) kept.splice(lines.findIndex((line) => isEntryOf(line, link)), 0, NOTHING)
  return kept.join('\n')
}
