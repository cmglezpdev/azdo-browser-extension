import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { around, buildStack, mergeOrder, type PrCommits } from './stack'

/* Runs on real git histories, so merges, stacks and diverged branches have the shape git gives them. */

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'azx-stack-'))
  git('init', '-q', '-b', 'release')
  commit('base')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], {
    cwd: dir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()
const commit = (message: string) => git('commit', '-q', '--allow-empty', '-m', message)
const branch = (name: string, from: string) => git('checkout', '-q', '-b', name, from)
const on = (name: string) => git('checkout', '-q', name)
const merge = (name: string) => git('merge', '-q', '--no-ff', '--no-edit', name)
const revs = (...args: string[]) => git('rev-list', ...args).split('\n').filter(Boolean)
const pr = (id: number, source: string, target = 'release'): PrCommits => ({
  id,
  sourceRef: source,
  targetRef: target,
  head: git('rev-parse', source),
  commits: new Set(revs(source, `^${target}`)),
  firstParent: revs('--first-parent', source, `^${target}`),
})
const summary = (prs: PrCommits[], id: number) =>
  buildStack(prs).dependencies.get(id)!.map(({ prId, via, commits, behind }) => ({ prId, via, commits: commits.length, behind }))

test('a PR merged into mine is a dependency, and its commits are not mine', () => {
  branch('core', 'release')
  commit('core 1')
  commit('core 2')
  branch('mine', 'release')
  commit('mine 1')
  merge('core')
  const prs = [pr(1, 'core'), pr(2, 'mine')]
  expect(summary(prs, 2)).toEqual([{ prId: 1, via: 'contains', commits: 2, behind: 0 }])
  expect(summary(prs, 1)).toEqual([])
})

test('reports how many commits the merged PR has gained since', () => {
  branch('core', 'release')
  commit('core 1')
  branch('mine', 'release')
  merge('core')
  on('core')
  commit('core 2')
  expect(summary([pr(1, 'core'), pr(2, 'mine')], 2)).toEqual([{ prId: 1, via: 'contains', commits: 1, behind: 1 }])
})

test('a branch cut from another PR depends on it, whichever PR was opened first', () => {
  branch('base-pr', 'release')
  commit('a')
  branch('top-pr', 'base-pr')
  commit('b')
  for (const [baseId, topId] of [[1, 2], [2, 1]] as const) {
    const prs = [pr(baseId, 'base-pr'), pr(topId, 'top-pr')]
    expect(summary(prs, topId)).toEqual([{ prId: baseId, via: 'contains', commits: 1, behind: 0 }])
    expect(summary(prs, baseId)).toEqual([])
  }
})

test('a PR that targets another PR branch depends on it', () => {
  branch('base-pr', 'release')
  commit('a')
  branch('top-pr', 'base-pr')
  commit('b')
  expect(summary([pr(1, 'base-pr'), pr(2, 'top-pr', 'base-pr')], 2)).toEqual([{ prId: 1, via: 'target', commits: 0, behind: 0 }])
})

test('two PRs that both merged a third one do not depend on each other', () => {
  branch('core', 'release')
  commit('core 1')
  for (const name of ['left', 'right']) {
    branch(name, 'release')
    commit(name)
    merge('core')
  }
  const prs = [pr(1, 'core'), pr(2, 'left'), pr(3, 'right')]
  expect(summary(prs, 2).map((d) => d.prId)).toEqual([1])
  expect(summary(prs, 3).map((d) => d.prId)).toEqual([1])
})

test('merging the target branch in does not create a dependency', () => {
  branch('mine', 'release')
  commit('mine 1')
  on('release')
  commit('landed')
  on('mine')
  merge('release')
  branch('other', 'release')
  commit('other 1')
  expect(summary([pr(1, 'mine'), pr(2, 'other')], 1)).toEqual([])
})

test('orders a chain from the first PR to merge to the last, from any PR in it', () => {
  branch('a', 'release')
  commit('a')
  branch('b', 'a')
  commit('b')
  branch('c', 'release')
  commit('c')
  merge('b')
  branch('alone', 'release')
  commit('alone')
  const stack = buildStack([pr(9, 'a'), pr(5, 'b'), pr(7, 'c'), pr(1, 'alone')])
  for (const id of [9, 5, 7]) expect(mergeOrder(stack, id)).toEqual([9, 5, 7])
  expect(mergeOrder(stack, 1)).toEqual([1])
})

test('a PR merged into mine stays below it after it gains commits, even with a branch merged into both', () => {
  branch('side', 'release')
  commit('side')
  branch('base-pr', 'release')
  commit('a')
  merge('side')
  branch('mine', 'release')
  commit('m')
  merge('base-pr')
  on('base-pr')
  commit('a 2')
  const prs = [pr(1, 'mine'), pr(2, 'base-pr')]
  expect(summary(prs, 1)).toEqual([{ prId: 2, via: 'contains', commits: 3, behind: 1 }])
  expect(summary(prs, 2)).toEqual([])
})

test('splits a stack into the PRs to merge before this one and the PRs built on it, and leaves out siblings', () => {
  branch('a', 'release')
  commit('a')
  branch('b', 'a')
  commit('b')
  branch('c', 'b')
  commit('c')
  branch('sibling', 'a')
  commit('sibling')
  const stack = buildStack([pr(1, 'a'), pr(2, 'b'), pr(3, 'c'), pr(4, 'sibling')])
  expect(around(stack, 2)).toEqual({ before: [1], after: [3] })
  expect(around(stack, 3)).toEqual({ before: [1, 2], after: [] })
  expect(around(stack, 1)).toEqual({ before: [], after: [2, 3, 4] })
})
