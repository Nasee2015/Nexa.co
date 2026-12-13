import * as React from "react"
import { AppContext, type AppContextValue } from "./app-context"

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState(false)

  const toggleSidebarCollapsed = React.useCallback(() => {
    setIsSidebarCollapsed((prev) => !prev)
  }, [])

  const value = React.useMemo<AppContextValue>(
    () => ({
      isSidebarCollapsed,
      toggleSidebarCollapsed,
    }),
    [isSidebarCollapsed, toggleSidebarCollapsed]
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
