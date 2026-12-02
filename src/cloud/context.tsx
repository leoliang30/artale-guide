import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { TrackerStore } from './store'

const Context = createContext<TrackerStore | null>(null)

export function CloudProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => new TrackerStore(import.meta.env.VITE_ARTALE_CLOUD === 'true'))
  useEffect(() => store.start(), [store])
  return <Context.Provider value={store}>{children}</Context.Provider>
}

export function useCloud() {
  const store = useContext(Context)
  if (!store) throw new Error('CloudProvider is required')
  return { store, view: useSyncExternalStore(store.subscribe, store.getView) }
}
