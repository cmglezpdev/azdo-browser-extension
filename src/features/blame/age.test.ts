import { expect, test } from 'vitest'
import { isOld, relativeAge } from './age'

const NOW = Date.parse('2026-12-14T12:00:00Z')

test.each([
  ['2026-12-14T11:59:40Z', 'just now'],
  ['2026-12-14T11:00:00Z', '1 hour ago'],
  ['2026-12-11T10:00:00Z', '3 days ago'],
  ['2026-11-13T12:00:00Z', '1 month ago'],
  ['2025-12-20T12:00:00Z', '11 months ago'],
  ['2023-10-01T12:00:00Z', '3 years ago'],
])('%s reads as %s', (date, expected) => {
  expect(relativeAge(date, NOW)).toBe(expected)
})

test('code is old after a year', () => {
  expect(isOld('2025-12-20T12:00:00Z', NOW)).toBe(false)
  expect(isOld('2025-12-13T12:00:00Z', NOW)).toBe(true)
})
