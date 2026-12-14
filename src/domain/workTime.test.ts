import { expect, test } from 'vitest'
import { describeWorkTime } from './workTime'

test('with an estimate, shows both and says what is left', () => {
  expect(describeWorkTime({ spent: 3.5, estimate: 8 })).toEqual({ text: '3.5h / 8h', tooltip: '3.5h spent of 8h estimated, 4.5h left' })
  expect(describeWorkTime({ spent: 9, estimate: 8 })).toEqual({ text: '9h / 8h', tooltip: '9h spent of 8h estimated, 1h over' })
  expect(describeWorkTime({ spent: 8, estimate: 8 })).toEqual({ text: '8h / 8h', tooltip: '8h spent of 8h estimated, 0h left' })
  expect(describeWorkTime({ spent: null, estimate: 8 })).toEqual({ text: '0h / 8h', tooltip: '0h spent of 8h estimated, 8h left' })
})

test('without an estimate, shows only the time spent', () => {
  expect(describeWorkTime({ spent: 3.5, estimate: null })).toEqual({ text: '3.5h', tooltip: '3.5h spent, no estimate' })
})

test('without either, there is nothing to show', () => {
  expect(describeWorkTime({ spent: null, estimate: null })).toBeNull()
})

test('trims the noise of sums', () => {
  expect(describeWorkTime({ spent: 7.6000001, estimate: 8 })).toEqual({ text: '7.6h / 8h', tooltip: '7.6h spent of 8h estimated, 0.4h left' })
  expect(describeWorkTime({ spent: 8.0000001, estimate: 8 })?.tooltip).toBe('8h spent of 8h estimated, 0h left')
})
