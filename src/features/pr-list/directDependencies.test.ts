import { expect, test } from 'vitest'
import type { Dependency } from '@/domain/stack'
import { directDependencies } from './directDependencies'

const stack = (edges: Record<number, number[]>) => ({
  dependencies: new Map(
    Object.entries(edges).map(([id, on]) => [Number(id), on.map((prId): Dependency => ({ prId, via: 'contains', commits: ['c'], behind: 0 }))]),
  ),
})
const direct = (edges: Record<number, number[]>, prId: number) => directDependencies(stack(edges), prId).map((dependency) => dependency.prId)

test('a chain shows only the next PR down', () => {
  const chain = { 3: [2, 1], 2: [1], 1: [] }
  expect(direct(chain, 3)).toEqual([2])
  expect(direct(chain, 2)).toEqual([1])
  expect(direct(chain, 1)).toEqual([])
})

test('two independent dependencies both show', () => {
  expect(direct({ 3: [2, 1], 2: [], 1: [] }, 3)).toEqual([2, 1])
})

test('PRs merged into each other do not hide one another', () => {
  expect(direct({ 3: [2, 1], 2: [1], 1: [2] }, 3)).toEqual([2, 1])
})

test('an unknown PR has none', () => {
  expect(direct({}, 9)).toEqual([])
})
