import { createThread, getThreads, updateComment } from '@/azdo/client'
import type { RepoRef } from '@/domain/model'
import { addLink, crossOutLink, hasLink, ownLists, removeLink, type ListEntry, type OwnList, type PrLink } from './list'

export interface Target {
  repoRef: RepoRef
  prId: number
  meId: string
}

/** Tabs take turns, so two of them never write over each other. */
const withOwnLists = <T>({ repoRef, prId, meId }: Target, work: (lists: OwnList[]) => Promise<T>): Promise<T> =>
  navigator.locks.request('azx-waiting-on', async () => work(ownLists(await getThreads(repoRef, prId), meId)))

const save = ({ repoRef, prId }: Target, { threadId, commentId }: OwnList, text: string) =>
  updateComment(repoRef, prId, threadId, commentId, text)

async function add(target: Target, lists: OwnList[], link: PrLink): Promise<void> {
  const [list] = lists
  if (lists.some(({ text }) => hasLink(text, link))) return
  if (list) await save(target, list, addLink(list.text, link))
  else await createThread(target.repoRef, target.prId, addLink(null, link))
}

export const addToList = (target: Target, link: PrLink) => withOwnLists(target, (lists) => add(target, lists, link))

/** Gives back its undo, or null when there was nothing to remove. */
export const removeFromList = (target: Target, { link, linked }: ListEntry): Promise<(() => Promise<void>) | null> =>
  withOwnLists(target, async (lists) => {
    const listed = lists.filter(({ text }) => hasLink(text, link))
    const changes = (linked && listed.length === 0 ? lists.slice(0, 1) : listed)
      .map((list) => ({ list, after: (linked ? crossOutLink : removeLink)(list.text, link) }))
      .filter(({ list, after }) => after !== list.text)
    if (linked && lists.length === 0) await createThread(target.repoRef, target.prId, crossOutLink(null, link))
    else if (changes.length === 0) return null
    for (const { list, after } of changes) await save(target, list, after)
    return () =>
      withOwnLists(target, async (now) => {
        const untouched = changes.filter(({ list, after }) => now.some(({ threadId, text }) => threadId === list.threadId && text === after))
        // The old text also has the line's place and its note. After another edit, only the line can come back.
        if (untouched.length === 0) return add(target, now, link)
        for (const { list } of untouched) await save(target, list, list.text)
      })
  })
