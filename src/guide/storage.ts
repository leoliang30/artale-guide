import { useState } from 'react'

export function useGuideStorage<T>(key: string, fallback: T) {
  const storageKey = 'artale.guide.' + key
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
