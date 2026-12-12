import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { Plus } from "lucide-react"
import { PageHeading, StatusBadge } from "@/components/common"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { SelectInput, TextInput } from "@/components/forms"
import { useFinance } from "@/hooks/use-finance"
import { useToast } from "@/hooks/use-toast"
import { FinanceSubNav } from "../components/FinanceSubNav"
import { formatMoney, getCompanyShortCode } from "../utils/formatters"

export const FinanceSettingsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const {
    incomeCategories,
    expenseCategories,
    expenseApprovalRules,
    addCategory,
  } = useFinance()
  const { success, error: toastError } = useToast()

  const companyIncomeCats = React.useMemo(
    () => incomeCategories.filter((c) => c.companyId === activeCompany.id),
    [incomeCategories, activeCompany.id]
  )
  const companyExpenseCats = React.useMemo(
    () => expenseCategories.filter((c) => c.companyId === activeCompany.id),
    [expenseCategories, activeCompany.id]
  )
  const companyRules = React.useMemo(
    () => expenseApprovalRules.filter((r) => r.companyId === activeCompany.id),
    [expenseApprovalRules, activeCompany.id]
  )

  const [kind, setKind] = React.useState<"income" | "expense">("expense")
  const [catName, setCatName] = React.useState("")
  const [catDesc, setCatDesc] = React.useState("")

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      addCategory(activeCompany.id, kind, catName, catDesc)
      success("Category added", `Created ${kind} category "${catName}".`)
      setCatName("")
      setCatDesc("")
    } catch (err) {
      toastError(
        "Category creation failed",
        err instanceof Error ? err.message : "Error"
      )
    }
  }

  const shortCode = getCompanyShortCode(activeCompany.code)

  return (
    <div className="space-y-6">
      <PageHeading
        title="Finance Settings & Configuration"
        description={`Configure income/expense categories, approval thresholds, and company-isolated document sequences for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Finance", href: "/finance" },
          { label: "Settings" },
        ]}
      />

      <FinanceSubNav section="finance" />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Add Finance Category</CardTitle>
            <CardDescription>
              Company-isolated income & expense reporting categories
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddCategory} className="space-y-3">
              <SelectInput
                label="Category Type"
                value={kind}
                onChange={(e) => setKind(e.target.value as "income" | "expense")}
                options={[
                  { value: "income", label: "Income Category" },
                  { value: "expense", label: "Expense Category" },
                ]}
              />
              <TextInput
                label="Category Name"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Travel & Client Hosting"
                required
              />
              <TextInput
                label="Description"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Optional accounting notes"
              />
              <Button type="submit" size="sm">
                <Plus className="mr-1.5 h-4 w-4" />
                Save Category
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Document Numbering Sequences
            </CardTitle>
            <CardDescription>
              Concurrency-safe prefixes enforced per company via PostgreSQL
              document_sequences
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {[
              { type: "Invoices", prefix: `INV-${shortCode}-####` },
              { type: "Quotations", prefix: `QUO-${shortCode}-####` },
              { type: "Client Payments", prefix: `PAY-${shortCode}-####` },
              { type: "Payroll Runs", prefix: `PRL-${shortCode}-####` },
            ].map((seq) => (
              <div
                key={seq.type}
                className="flex items-center justify-between rounded border border-border px-3 py-2"
              >
                <span className="font-medium">{seq.type}</span>
                <code className="rounded bg-muted px-2 py-0.5 text-xs">
                  {seq.prefix}
                </code>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Active Categories</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Income Categories ({companyIncomeCats.length})
              </h4>
              <div className="space-y-1.5 text-sm">
                {companyIncomeCats.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded border border-border px-3 py-1.5"
                  >
                    <span>{c.name}</span>
                    <StatusBadge
                      status="active"
                      variant="success"
                      label="Active"
                    />
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Expense Categories ({companyExpenseCats.length})
              </h4>
              <div className="space-y-1.5 text-sm">
                {companyExpenseCats.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded border border-border px-3 py-1.5"
                  >
                    <span>{c.name}</span>
                    <StatusBadge
                      status="active"
                      variant="success"
                      label="Active"
                    />
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Expense Approval Thresholds
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {companyRules.map((rule) => (
              <div
                key={rule.id}
                className="flex items-center justify-between rounded border border-border px-3 py-2"
              >
                <div>
                  <div className="font-medium">{rule.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {formatMoney(rule.minAmount, activeCompany.currency)} —{" "}
                    {rule.maxAmount !== null
                      ? formatMoney(rule.maxAmount, activeCompany.currency)
                      : "Unlimited"}
                  </div>
                </div>
                <StatusBadge
                  status={rule.requiresCeoApproval ? "CEO" : "Manager"}
                  variant={rule.requiresCeoApproval ? "warning" : "info"}
                  label={rule.requiresCeoApproval ? "CEO Sign-off" : "Manager"}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
