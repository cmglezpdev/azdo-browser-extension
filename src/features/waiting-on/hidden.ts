import { useEffect, useState } from 'react'
import { storage } from 'wxt/utils/storage'

/** The pull requests that the user hid on the pull request `page`. Both are a `linkKey`. */
const hiddenOn = (page: string) => storage.defineItem<string[]>(`local:waiting-on-hidden:${page}`, { fallback: [] })

/** Null until it is read, so a hidden row never flashes. */
export function useHidden(page: string): string[] | null {
  const [read, setRead] = useState<{ page: string; keys: string[] } | null>(null)
  useEffect(() => {
    let current = true
    const item = hiddenOn(page)
    const load = async () => {
      const keys = await item.getValue()
      if (current) setRead({ page, keys })
    }
    void load()
    const unwatch = item.watch(load)
    return () => {
      current = false
      unwatch()
    }
  }, [page])
  return read?.page === page ? read.keys : null
}

/** Clicks and tabs take turns, so none of them writes over another. */
export const setHidden = (page: string, key: string, hide: boolean): Promise<void> =>
  navigator.locks.request('azx-waiting-on', async () => {
    const item = hiddenOn(page)
    const others = (await item.getValue()).filter((other) => other !== key)
    await item.setValue(hide ? [...others, key] : others)
  })
