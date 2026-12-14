import { parseRoute, prUrl } from '@/app/route'
import type { RepoRef, Thread } from '@/domain/model'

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

/** Reads a pasted link, or `!123` for the repository of the page. */
export function parseInput(text: string, repoRef: RepoRef): PrLink | null {
  const id = /^!?(\d+)$/.exec(text.trim())?.[1]
  return id ? toLink(repoRef, Number(id)) : (findLinks(text)[0] ?? null)
}

const MARKER = '<!-- azx:waiting-on -->'
const NOTHING = 'Nothing right now.'

/** An entry is a list item, and its first link is the pull request. Links anywhere else are notes. */
const entryOf = (line: string): PrLink | undefined => (/^\s*[-*+]\s/.test(line) ? findLinks(line)[0] : undefined)

const isEntryOf = (line: string, link: PrLink) => {
  const entry = entryOf(line)
  return entry !== undefined && linkKey(entry) === linkKey(link)
}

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

export interface ListEntry {
  link: PrLink
  /** True when it is in the viewer's own comment. Azure DevOps lets only the author edit a comment. */
  own: boolean
}

/** Everybody's entries, without duplicates. */
export function readList(threads: Thread[], meId: string | null): ListEntry[] {
  const entries = new Map<string, ListEntry>()
  for (const [{ author, text }] of threads.filter(isList).map((thread) => thread.comments)) {
    for (const line of text.split('\n')) {
      const link = entryOf(line)
      if (!link) continue
      const known = entries.get(linkKey(link))
      entries.set(linkKey(link), { link: known?.link ?? link, own: known?.own || author.id === meId })
    }
  }
  return [...entries.values()]
}

export const hasLink = (text: string, link: PrLink) => text.split('\n').some((line) => isEntryOf(line, link))

const toLine = ({ repoRef, prId }: PrLink) => `- [${repoRef.repo} !${prId}](${prUrl(repoRef, prId)})`

/** The comment with `link` in it. `text` is null when there is no comment yet. */
export function addLink(text: string | null, link: PrLink): string {
  if (text === null) return ['**Waiting on**', '', toLine(link), '', MARKER].join('\n')
  if (hasLink(text, link)) return text
  const lines = text.split('\n')
  const last = lines.findLastIndex(entryOf)
  const nothing = lines.findIndex((line) => line.trim() === NOTHING)
  if (last >= 0) {
    // A note can go on in the indented lines under its entry.
    let at = last + 1
    while (/^\s+\S/.test(lines[at] ?? '')) at++
    lines.splice(at, 0, toLine(link))
  } else if (nothing >= 0) {
    lines[nothing] = toLine(link)
  } else {
    lines.splice(lines.findIndex((line) => line.includes(MARKER)), 0, '', toLine(link), '')
  }
  return lines.join('\n')
}

export function removeLink(text: string, link: PrLink): string {
  if (!hasLink(text, link)) return text
  const lines = text.split('\n')
  const kept = lines.filter((line) => !isEntryOf(line, link))
  if (!kept.some(entryOf)) kept.splice(lines.findIndex((line) => isEntryOf(line, link)), 0, NOTHING)
  return kept.join('\n')
}
