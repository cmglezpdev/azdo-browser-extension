/** In hours. Null when nobody filled it in. */
export interface WorkTime {
  spent: number | null
  estimate: number | null
}

const round = (hours: number) => Math.round(hours * 100) / 100

/** Null when there is no time to show. */
export function describeWorkTime({ spent, estimate }: WorkTime): { text: string; tooltip: string } | null {
  if (estimate === null) {
    if (spent === null) return null
    const text = `${round(spent)}h`
    return { text, tooltip: `${text} spent, no estimate` }
  }
  const left = round(estimate - (spent ?? 0))
  return {
    text: `${round(spent ?? 0)}h / ${round(estimate)}h`,
    tooltip: `${round(spent ?? 0)}h spent of ${round(estimate)}h estimated, ${left < 0 ? `${-left}h over` : `${left}h left`}`,
  }
}
