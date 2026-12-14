const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 60],
  ['month', 30 * 24 * 60],
  ['day', 24 * 60],
  ['hour', 60],
  ['minute', 1],
]
const format = new Intl.RelativeTimeFormat('en', { style: 'narrow' })

export function age(date: string, now = Date.now()): string {
  const minutes = (now - Date.parse(date)) / 60_000
  const [unit, size] = UNITS.find(([, size]) => minutes >= size) ?? []
  return unit ? format.format(-Math.floor(minutes / size!), unit) : 'just now'
}
