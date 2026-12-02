import { createContext, useContext, useState } from 'react'

export const GuideAccount = createContext<string | undefined>(undefined)

export function useGuideStorage<T>(key: string, fallback: T) {
  const accountUid = useContext(GuideAccount)
  const storageKey = 'artale.guide.' + (accountUid === undefined ? '' : 'account.' + encodeURIComponent(accountUid) + '.') + key
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      return raw ? JSON.parse(raw) as T : fallback
    } catch {
      return fallback
    }
  })
  function save(next: T) {
    setValue(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      return true
    } catch {
      return false
    }
  }
  return [value, save] as const
}
