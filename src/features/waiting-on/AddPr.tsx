import { useMutation } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { keys, queryClient, usePrStates, type PrState } from '@/azdo/queries'
import type { PullRequest, Thread } from '@/domain/model'
import { useSettled } from '@/features/pr-page/useSettled'
import { findLinks, linkKey, parseInput, repoRefFrom, toLink, type ListEntry, type PrLink } from './list'
import { PrRow } from './PrRow'
import { addToList, type Target } from './saveList'
import { SignIns } from './SignIns'

const canAdd = (state: PrState | undefined) => state?.kind === 'known' || state?.kind === 'signed-out'

interface AddPrProps {
  target: Target
  pr: PullRequest
  threads: Thread[]
  entries: ListEntry[]
}

export function AddPr({ target, pr, threads, entries }: AddPrProps) {
  const { repoRef, prId } = target
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const settled = useSettled(text.trim(), 200)
  const typed = text.trim() && settled

  const add = useMutation({
    mutationFn: (link: PrLink) => addToList(target, link),
    onSuccess: (_, link) => {
      setText((now) => {
        const current = parseInput(now, repoRef)
        return current && linkKey(current) === linkKey(link) ? '' : now
      })
      input.current?.focus()
      return queryClient.invalidateQueries({ queryKey: keys.threads(repoRef, prId) })
    },
  })

  const self = linkKey(toLink(repoRef, prId))
  const listed = new Set(entries.map(({ link }) => linkKey(link)))
  const link = parseInput(typed, repoRef)
  const message = (() => {
    if (!typed) return add.isSuccess ? `Added !${add.variables.prId}.` : 'It can be in another repository or organization.'
    if (!link) return 'This is not a link to a pull request, or a number such as !123.'
    if (linkKey(link) === self) return 'This is the pull request you are on.'
    return listed.has(linkKey(link)) ? `!${link.prId} is already in the list.` : null
  })()
  const found = message ? null : link

  const texts = [pr.description, ...threads.flatMap((thread) => thread.comments.map((comment) => comment.text))]
  const suggested = findLinks(texts.join('\n')).filter((candidate) => {
    const key = linkKey(candidate)
    return key !== self && !listed.has(key) && !(found && key === linkKey(found))
  })

  const links = found ? [found, ...suggested] : suggested
  const refs = links.map((candidate) => ({ repoRef: repoRefFrom(repoRef.orgUrl, candidate), prId: candidate.prId }))
  const states = usePrStates(refs)
  const submit = (candidate: PrLink) => !add.isPending && add.mutate(candidate)
  const rows = links.map((candidate, index) => (
    <PrRow key={linkKey(candidate)} {...refs[index]!} state={states[index]!}>
      {canAdd(states[index]) && (
        <button
          type="button"
          aria-label={`Add !${candidate.prId} to the list`}
          className="bolt-button enabled bolt-focus-treatment flex-noshrink"
          onClick={() => submit(candidate)}
        >
          Add
        </button>
      )}
    </PrRow>
  ))

  return (
    <>
      <div className="azx-search bolt-textfield flex-row flex-center">
        <input
          ref={input}
          autoFocus
          aria-label="Pull request link or number"
          className="bolt-textfield-input flex-grow"
          placeholder="Paste a link, or type !123"
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && found && settled === text.trim() && canAdd(states[0])) submit(found)
          }}
        />
      </div>
      <div className="azx-waiting-result">
        <p className="azx-waiting-note secondary-text" role="status">
          {message}
        </p>
        {found && <ul aria-label="Found">{rows[0]}</ul>}
      </div>
      {add.error && (
        <p className="azx-error" role="alert">
          {add.error.message}
        </p>
      )}
      {suggested.length > 0 && (
        <>
          <div className="azx-waiting-label body-s secondary-text font-weight-semibold">Linked in this pull request</div>
          <ul aria-label="Linked in this pull request" className="azx-waiting-suggested">
            {found ? rows.slice(1) : rows}
          </ul>
        </>
      )}
      <SignIns prs={refs.map((ref, index) => ({ ...ref, state: states[index]! }))} />
    </>
  )
}
