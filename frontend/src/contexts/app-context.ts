import * as React from "react"

export interface AppContextValue {
  isSidebarCollapsed: boolean
  toggleSidebarCollapsed: () => void
}

export const AppContext = React.createContext<AppContextValue | undefined>(
  undefined
)
AppContext.displayName = "AppContext"
