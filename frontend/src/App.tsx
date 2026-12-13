import { BrowserRouter } from "react-router-dom";
import { Toaster } from "@/components";
import { AppProvider, ThemeProvider } from "@/contexts";
import { AppRoutes } from "@/routes";

export function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AppProvider>
          <AppRoutes />
          <Toaster />
        </AppProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

export default App;
