const HTML_TAG =
  /<\/?(?:a|b|blockquote|br|code|details|div|em|h[1-6]|hr|i|img|kbd|li|ol|p|picture|pre|s|source|span|strong|sub|summary|sup|table|tbody|td|th|thead|tr|u|ul)\b[^>]*>/gi
const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }
const GUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const MAX_LENGTH = 280

/** A comment as one line of plain text. `names` maps lower-case user ids to names, for `@<id>` mentions. */
export function excerpt(markdown: string, names: ReadonlyMap<string, string>): string {
  const text = markdown
    .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    .replace(/@<([^>]+)>/g, (_, who: string) => `@${names.get(who.toLowerCase()) ?? (GUID.test(who) ? 'someone' : who)}`)
    .replace(/<br\s*\/?>|<\/(?:p|div|h[1-6]|summary)>/gi, '\n')
    .replace(HTML_TAG, '')
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, name: string) => ENTITIES[name]!)
    .split(/\n\s*\n/)
    .map(plainBlock)
    .filter(Boolean)
    .reduce((before, block) => (/(?:^|[.!?:;,])$/.test(before) ? `${before} ${block}` : `${before} · ${block}`), '')
    .trim()
  return text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH).trimEnd()}…` : text
}

const plainBlock = (block: string) =>
  block
    .split('\n')
    .filter((line) => !/^\s*(?:```.*|~~~.*|[-*_=]{3,}|\|?[\s:|-]*-{3,}[\s:|-]*)\s*$/.test(line))
    .map((line) =>
      line
        .replace(/^\s*(?:>\s?)*(?:#{1,6}\s+|[-*+]\s+(?:\[[ x]\]\s+)?|\d+[.)]\s+)?/i, '')
        .replace(/^\||\|\s*$/g, '')
        .replace(/\s\|\s/g, ' '),
    )
    .join(' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|~~)(?=\S)(.+?)(?<=\S)\1/g, '$2')
    .replace(/(?<![\w*])\*(?=\S)([^*]+?)(?<=\S)\*(?![\w*])/g, '$1')
    .replace(/(?<!\w)(_{1,2})(?=\S)([^_]+?)(?<=\S)\1(?!\w)/g, '$2')
    .replace(/`+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
