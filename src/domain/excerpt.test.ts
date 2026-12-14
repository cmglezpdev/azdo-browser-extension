import { expect, test } from 'vitest'
import { excerpt } from './excerpt'

const plain = (markdown: string, names: [string, string][] = []) => excerpt(markdown, new Map(names))

test('a bot finding reads as its title, severity and text', () => {
  const finding = `### Response adjusted still uses \`Sp\` flag

**Medium Severity**

<!-- DESCRIPTION START -->
The **adjusted** value reads the [old flag](https://x.test/a), so it is wrong.
<!-- DESCRIPTION END -->`
  expect(plain(finding)).toBe('Response adjusted still uses Sp flag · Medium Severity · The adjusted value reads the old flag, so it is wrong.')
})

test('keeps code that looks like markup or emphasis', () => {
  expect(plain('Use `List<string>` and user_first_name, not a * b * c')).toBe('Use List<string> and user_first_name, not a * b * c')
})

test('drops html, fences, rules, quotes, lists and tables', () => {
  expect(plain('Done at 10:47.<br/><br/>---<br/><a href="vstfs:///Build/30">Session</a>')).toBe('Done at 10:47. Session')
  expect(plain('> why?\n\n- [ ] one\n- two\n\n```ts\nconst a = 1\n```')).toBe('why? one two · const a = 1')
  expect(plain('| File | Risk |\n| --- | --- |\n| a.ts | low |')).toBe('File Risk a.ts low')
})

test('names the people it mentions', () => {
  const id = 'E812A807-4726-692A-A191-8E643C43F075'
  expect(plain(`@<${id}> please look`, [[id.toLowerCase(), 'Ana']])).toBe('@Ana please look')
  expect(plain(`@<${id}> please look`)).toBe('@someone please look')
  expect(plain('@<copilot> add a readme')).toBe('@copilot add a readme')
})

test('is empty when there is only a hidden comment', () => {
  expect(plain('<!-- marker -->')).toBe('')
})

test('cuts a very long comment', () => {
  expect(plain('word '.repeat(500)).length).toBeLessThan(300)
})
