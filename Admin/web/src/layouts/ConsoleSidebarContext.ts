import { createContext, useContext, type RefObject } from 'react'

export interface ConsoleSidebarContextValue {
  slotRef: RefObject<HTMLDivElement | null>
  setDetailSidebarActive: (active: boolean) => void
}

export const ConsoleSidebarContext = createContext<ConsoleSidebarContextValue | null>(null)

export function useConsoleSidebar() {
  return useContext(ConsoleSidebarContext)
}
