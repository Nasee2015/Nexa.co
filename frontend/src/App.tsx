import { BrowserRouter } from "react-router-dom"
import { Toaster } from "@/components"
import { AppProvider } from "@/contexts"
import { AppRoutes } from "@/routes"

export function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppRoutes />
        <Toaster />
      </AppProvider>
    </BrowserRouter>
  )
}

export default App
