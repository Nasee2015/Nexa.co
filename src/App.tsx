import { BrowserRouter } from "react-router-dom"
import { AuthProvider } from "@/context/AuthContext"
import { CompanyProvider } from "@/context/CompanyContext"
import { ModuleProvider } from "@/context/ModuleContext"
import { CrmProvider } from "@/context/CrmContext"
import { DeliveryProvider } from "@/context/DeliveryContext"
import { TaskProvider } from "@/context/TaskContext"
import { PerformanceProvider } from "@/context/PerformanceContext"
import { HrProvider } from "@/context/HrContext"
import { FinanceProvider } from "@/context/FinanceContext"
import { ReportsProvider } from "@/context/ReportsContext"
import { NotificationProvider } from "@/context/NotificationContext"
import { DocumentProvider } from "@/context/DocumentContext"
import { DataOpsProvider } from "@/context/DataOpsContext"
import { SecurityProvider } from "@/context/SecurityContext"
import { Toaster } from "@/components/ui/sonner"
import { AppRoutes } from "@/routes"

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <CompanyProvider>
          <ModuleProvider>
          <CrmProvider>
            <DeliveryProvider>
              <TaskProvider>
                <PerformanceProvider>
                  <HrProvider>
                    <FinanceProvider>
                      <ReportsProvider>
                        <NotificationProvider>
                          <DocumentProvider>
                            <DataOpsProvider>
                              <SecurityProvider>
                                <AppRoutes />
                                <Toaster />
                              </SecurityProvider>
                            </DataOpsProvider>
                          </DocumentProvider>
                        </NotificationProvider>
                      </ReportsProvider>
                    </FinanceProvider>
                  </HrProvider>
                </PerformanceProvider>
              </TaskProvider>
            </DeliveryProvider>
          </CrmProvider>
          </ModuleProvider>
        </CompanyProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
