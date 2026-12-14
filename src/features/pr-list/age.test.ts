import { expect, test } from 'vitest'
import { age } from './age'

test.each([
  ['2026-12-14T11:59:40Z', 'just now'],
  ['2026-12-14T11:15:00Z', '45m ago'],
  ['2026-12-14T09:00:00Z', '3h ago'],
  ['2026-12-11T10:00:00Z', '3d ago'],
  ['2026-09-30T10:00:00Z', '2mo ago'],
  ['2025-11-27T10:00:00Z', '1y ago'],
])('%s is %s', (date, expected) => {
  expect(age(date, Date.parse('2026-12-14T12:00:00Z'))).toBe(expected)
})
