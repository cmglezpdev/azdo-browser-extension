import { parseRoute } from '@/app/route'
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

/** The pull requests that the author of `pr` links to, in the description or in a comment. */
export function linksOfAuthor(pr: PullRequest, threads: Thread[]): PrLink[] {
  const comments = threads.flatMap((thread) => thread.comments).filter(({ author }) => author.id === pr.author.id)
  const self = linkKey(toLink(pr.repoRef, pr.id))
  return findLinks([pr.description, ...comments.map(({ text }) => text)].join('\n')).filter((link) => linkKey(link) !== self)
}
