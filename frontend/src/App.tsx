import { BrowserRouter } from "react-router-dom";
import { Toaster } from "@/components";
import { AppProvider, AuthProvider, ThemeProvider } from "@/contexts";
import { AppRoutes } from "@/routes";

export function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <AppProvider>
            <AppRoutes />
            <Toaster />
          </AppProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

export default App;
