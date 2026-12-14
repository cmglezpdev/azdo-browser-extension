import { useEffect, useState } from 'react'
import { storage } from 'wxt/utils/storage'
import { DEFAULT_TEST_GLOBS } from '@/domain/globs'
import { DEFAULT_PROMPTS, type PromptPreset } from '@/domain/prompts'

export interface Settings {
  /** Display names of review bots whose summary comments are noise. */
  reviewBots: string[]
  autoCloseBotSummaries: 'mine' | 'all' | 'off'
  openActiveComments: boolean
  testGlobs: string[]
  hideTests: boolean
  hideOtherPrFiles: boolean
  prompts: PromptPreset[]
}

export const DEFAULT_SETTINGS: Settings = {
  reviewBots: ['Cursor'],
  autoCloseBotSummaries: 'mine',
  openActiveComments: true,
  testGlobs: DEFAULT_TEST_GLOBS,
  hideTests: false,
  hideOtherPrFiles: false,
  prompts: DEFAULT_PROMPTS,
}

const item = storage.defineItem<Partial<Settings>>('sync:settings', { fallback: {} })

export const loadSettings = async (): Promise<Settings> => ({ ...DEFAULT_SETTINGS, ...(await item.getValue()) })

export const saveSettings = async (change: Partial<Settings>) => item.setValue({ ...(await item.getValue()), ...change })

/** Null until the stored settings are read, so nothing acts on defaults the user has turned off. */
export function useSettings(): Settings | null {
  const [settings, setSettings] = useState<Settings | null>(null)
  useEffect(() => {
    void loadSettings().then(setSettings)
    return item.watch((stored) => setSettings({ ...DEFAULT_SETTINGS, ...stored }))
  }, [])
  return settings
}
