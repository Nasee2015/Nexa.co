import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { Download, ShieldCheck } from "lucide-react"
import { PageHeading } from "@/components/common"
import { SelectInput, TextInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useDataOps } from "@/hooks/use-data-ops"
import { useToast } from "@/hooks/use-toast"
import type { ExportEntityType } from "@/types/data-ops"
import { DataOpsSubNav } from "../components/DataOpsSubNav"

const EXPORT_MODULES: Array<{ value: ExportEntityType; label: string }> = [
  { value: "leads", label: "CRM Leads" },
  { value: "contacts", label: "Contacts" },
  { value: "clients", label: "Clients" },
  { value: "projects", label: "Projects" },
  { value: "tasks", label: "Tasks" },
  { value: "employees", label: "Employees" },
  { value: "attendance", label: "Attendance" },
  { value: "performance", label: "Performance & Points" },
  { value: "income", label: "Income Ledger" },
  { value: "expenses", label: "Expense Records" },
  { value: "invoices", label: "Client Invoices" },
  { value: "payroll", label: "Payroll Runs" },
  { value: "reports", label: "Executive Summary Reports" },
]

export const ExportCentrePage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { exportEntityDataset } = useDataOps()
  const { success, error: toastError } = useToast()

  const [entity, setEntity] = React.useState<ExportEntityType>("leads")
  const [format, setFormat] = React.useState<"CSV" | "XLSX" | "PDF">("XLSX")
  const [statusFilter, setStatusFilter] = React.useState("")

  const handleExport = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const res = exportEntityDataset({
        companyId: activeCompany.id,
        companyName: activeCompany.name,
        entity,
        format,
        statusFilter: statusFilter.trim() || undefined,
      })
      success(
        `Export completed (${res.rowCount} rows)`,
        `Generated ${res.fileName} and logged to export_jobs.`
      )
    } catch (err) {
      toastError(
        "Export denied",
        err instanceof Error ? err.message : "Insufficient permission"
      )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Enterprise Export Centre"
        description={`Permission-gated exports for ${activeCompany.name} across all 13 ERP entities in CSV, real OOXML XLSX, and PDF formats.`}
        breadcrumbs={[
          { label: "Data Operations", href: "/data/import" },
          { label: "Export Centre" },
        ]}
      />

      <DataOpsSubNav />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Configure Export Job</CardTitle>
            <CardDescription>
              Reuses canonical `export_jobs` table and verifies role
              permissions before exporting employee or financial records.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleExport} className="space-y-4">
              <SelectInput
                label="Export Dataset"
                value={entity}
                onChange={(e) =>
                  setEntity(e.target.value as ExportEntityType)
                }
                options={EXPORT_MODULES}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectInput
                  label="File Format"
                  value={format}
                  onChange={(e) =>
                    setFormat(e.target.value as "CSV" | "XLSX" | "PDF")
                  }
                  options={[
                    { value: "XLSX", label: "Excel Workbook (.xlsx)" },
                    { value: "CSV", label: "CSV Spreadsheet (.csv)" },
                    { value: "PDF", label: "Printable PDF Report (.pdf)" },
                  ]}
                />
                <TextInput
                  label="Optional Status Filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  placeholder="e.g. Open, Paid, Active"
                />
              </div>
              <Button type="submit" size="sm">
                <Download className="mr-1.5 h-4 w-4" />
                Generate & Download Export
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Export Security & Isolation Rules
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-muted-foreground">
            <p>
              • Every export is scoped strictly to{" "}
              <strong>{activeCompany.name}</strong> ({activeCompany.code}).
            </p>
            <p>
              • Financial (`income`, `expenses`, `invoices`, `payroll`) and
              employee exports deny `Viewer` and restricted roles before file
              generation.
            </p>
            <p>
              • Every completed export registers an immutable job in{" "}
              <code>export_jobs</code> and `report_activity_logs`.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
