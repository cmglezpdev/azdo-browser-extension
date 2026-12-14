import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { findBranches, getPullRequest, setTargetBranch } from '@/azdo/client'
import { branchName, type PullRequest } from '@/domain/model'

/** Search, pick, confirm. The page reloads after the change, because Azure DevOps rebuilds the whole pull request. */
export function ChangeTarget({ pr }: { pr: PullRequest }) {
  const [picked, setPicked] = useState<string | null>(null)
  return picked === null ? <BranchSearch pr={pr} onPick={setPicked} /> : <Confirm pr={pr} targetRef={picked} onBack={() => setPicked(null)} />
}

function useSettled(text: string, ms: number): string {
  const [settled, setSettled] = useState(text)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), ms)
    return () => clearTimeout(timer)
  }, [text, ms])
  return settled
}

function BranchSearch({ pr, onPick }: { pr: PullRequest; onPick: (ref: string) => void }) {
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const search = useSettled(text.trim(), 200)
  const { data, error, isFetching } = useQuery({
    queryKey: ['branches', pr.repoRef, search],
    queryFn: () => findBranches(pr.repoRef, search),
    placeholderData: keepPreviousData,
  })
  const branches = (data ?? []).filter((ref) => ref !== pr.sourceRef)
  const listId = useId()
  const listRef = useRef<HTMLUListElement>(null)
  const at = Math.min(active, branches.length - 1)

  useEffect(() => {
    listRef.current?.children[at]?.scrollIntoView({ block: 'nearest' })
  }, [at])

  const pick = (ref: string | undefined) => ref && ref !== pr.targetRef && onPick(ref)
  const loading = isFetching || search !== text.trim()

  return (
    <>
      <div className="azx-search bolt-textfield flex-row flex-center">
        <span className="fluent-icons-enabled">
          <span aria-hidden="true" className="prefix fabric-icon ms-Icon--Search" />
        </span>
        <input
          autoFocus
          role="combobox"
          aria-label="Find a branch"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={branches[at] ? `${listId}-${at}` : undefined}
          className="bolt-textfield-input flex-grow"
          placeholder="Find a branch"
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setActive(0)
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') setActive(Math.min(at + 1, branches.length - 1))
            else if (event.key === 'ArrowUp') setActive(Math.max(at - 1, 0))
            // While a search runs, the list still shows the branches of the one before.
            else if (event.key === 'Enter' && !loading) pick(branches[at])
            else return
            event.preventDefault()
          }}
        />
      </div>
      {error && <ErrorLine error={error} />}
      {!error && branches.length === 0 && <p className="azx-note secondary-text">{loading ? 'Searching…' : 'No branch has that name'}</p>}
      <ul ref={listRef} id={listId} role="listbox" aria-label="Branches" className="azx-options">
        {branches.map((ref, index) => {
          const current = ref === pr.targetRef
          return (
            <li
              key={ref}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === at}
              aria-disabled={current}
              title={branchName(ref)}
              onMouseMove={() => setActive(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(ref)}
            >
              <span className="fluent-icons-enabled">
                <span aria-hidden="true" className={`fabric-icon ms-Icon--${current ? 'CheckMark' : 'BranchMerge'}`} />
              </span>
              <span className="text-ellipsis flex-grow">{branchName(ref)}</span>
              {current && <span className="secondary-text">current</span>}
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Confirm({ pr, targetRef, onBack }: { pr: PullRequest; targetRef: string; onBack: () => void }) {
  const change = useMutation({
    mutationFn: async () => {
      const now = await getPullRequest(pr.repoRef, pr.id)
      if (now.targetRef !== targetRef) await setTargetBranch(pr.repoRef, pr.id, targetRef)
    },
    onSuccess: () => location.reload(),
  })
  const busy = change.isPending || change.isSuccess
  return (
    <div className="azx-confirm">
      <div className="font-weight-semibold">Change the target branch of !{pr.id}?</div>
      <dl>
        <dt className="secondary-text">From</dt>
        <dd>{branchName(pr.targetRef)}</dd>
        <dt className="secondary-text">To</dt>
        <dd>{branchName(targetRef)}</dd>
      </dl>
      {change.error && <ErrorLine error={change.error} />}
      <div className="azx-actions flex-row">
        <button type="button" className="bolt-button enabled bolt-focus-treatment" disabled={busy} onClick={onBack}>
          Back
        </button>
        <button
          type="button"
          autoFocus
          className={`bolt-button primary bolt-focus-treatment ${busy ? 'disabled' : 'enabled'}`}
          disabled={busy}
          // Holding Enter on a branch must not confirm it too.
          onKeyDown={(event) => event.repeat && event.preventDefault()}
          onClick={() => change.mutate()}
        >
          {busy ? 'Changing…' : 'Change target'}
        </button>
      </div>
    </div>
  )
}

const ErrorLine = ({ error }: { error: Error }) => (
  <p className="azx-error" role="alert">
    {error.message}
  </p>
)
