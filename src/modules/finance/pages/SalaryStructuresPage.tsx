import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { Plus } from "lucide-react"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import { FormDialog } from "@/components/dialogs"
import {
  DatePickerInput,
  NumberInput,
  SelectInput,
} from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import { useCrm } from "@/hooks/use-crm"
import { useFinance } from "@/hooks/use-finance"
import { useToast } from "@/hooks/use-toast"
import type { SalaryStructureRecord, SalaryType } from "@/types/finance"
import { FinanceSubNav } from "../components/FinanceSubNav"
import { formatMoney } from "../utils/formatters"

const SALARY_TYPES: SalaryType[] = [
  "Fixed Monthly",
  "Daily Wage",
  "Hourly",
  "Task Based",
  "Commission Based",
  "Bonus Based",
  "Combined Salary",
]

export const SalaryStructuresPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff } = useCrm()
  const { salaryStructures, payrollComponents, saveSalaryStructure } =
    useFinance()
  const { success, error: toastError } = useToast()

  const companyStaff = React.useMemo(
    () =>
      staff.filter((s) => s.companyId === activeCompany.id && s.isActiveMember),
    [staff, activeCompany.id]
  )
  const companyStructures = React.useMemo(
    () => salaryStructures.filter((s) => s.companyId === activeCompany.id),
    [salaryStructures, activeCompany.id]
  )

  const [isOpen, setIsOpen] = React.useState(false)
  const [membershipId, setMembershipId] = React.useState("")
  const [salaryType, setSalaryType] =
    React.useState<SalaryType>("Fixed Monthly")
  const [baseAmount, setBaseAmount] = React.useState("3500")
  const [dailyRate, setDailyRate] = React.useState("0")
  const [hourlyRate, setHourlyRate] = React.useState("0")
  const [effectiveFrom, setEffectiveFrom] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  )

  const handleOpenCreate = () => {
    setMembershipId(companyStaff[0]?.id ?? "")
    setSalaryType("Fixed Monthly")
    setBaseAmount("3500")
    setDailyRate("0")
    setHourlyRate("0")
    setIsOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      saveSalaryStructure({
        companyId: activeCompany.id,
        membershipId: membershipId || companyStaff[0]?.id || "",
        salaryType,
        baseAmount: Number(baseAmount) || 0,
        dailyRate: Number(dailyRate) || 0,
        hourlyRate: Number(hourlyRate) || 0,
        effectiveFrom,
      })
      success(
        "Salary structure saved",
        "Previous active structure archived with historical effective end date."
      )
      setIsOpen(false)
    } catch (err) {
      toastError(
        "Unable to save salary structure",
        err instanceof Error ? err.message : "Validation error"
      )
    }
  }

  const columns: DataTableColumn<SalaryStructureRecord>[] = [
    {
      id: "employee",
      header: "Employee",
      cell: (row) => {
        const emp = companyStaff.find((s) => s.id === row.membershipId)
        return (
          <div>
            <div className="font-medium">{emp?.name ?? row.membershipId}</div>
            <div className="text-xs text-muted-foreground">
              {emp?.role ?? "Staff"}
            </div>
          </div>
        )
      },
    },
    {
      id: "salaryType",
      header: "Compensation Model",
      accessorKey: "salaryType",
      sortable: true,
    },
    {
      id: "base",
      header: "Base / Rate",
      cell: (row) => (
        <div className="text-xs">
          <div>Base: {formatMoney(row.baseAmount, activeCompany.currency)}</div>
          {row.dailyRate > 0 && (
            <div>
              Daily: {formatMoney(row.dailyRate, activeCompany.currency)}
            </div>
          )}
          {row.hourlyRate > 0 && (
            <div>
              Hourly: {formatMoney(row.hourlyRate, activeCompany.currency)}
            </div>
          )}
        </div>
      ),
    },
    {
      id: "components",
      header: "Components",
      cell: (row) => {
        const comps = payrollComponents.filter(
          (c) => c.salaryStructureId === row.id
        )
        if (comps.length === 0) return "Base only"
        return comps
          .map(
            (c) =>
              `${c.componentName} (${c.componentType === "Allowance" ? "+" : "-"}${c.amountOrRate}${c.calcMode === "PercentageOfBase" ? "%" : ""})`
          )
          .join(", ")
      },
    },
    {
      id: "effective",
      header: "Effective Window",
      cell: (row) =>
        row.effectiveTo
          ? `${row.effectiveFrom} → ${row.effectiveTo}`
          : `From ${row.effectiveFrom}`,
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => (
        <StatusBadge
          status={row.isActive ? "active" : "inactive"}
          variant={row.isActive ? "success" : "outline"}
          label={row.isActive ? "Active" : "Historical"}
        />
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Salary Structures & Components"
        description={`Configure employee compensation plans for ${activeCompany.name} with effective dates and preserved historical versions.`}
        breadcrumbs={[
          { label: "Payroll", href: "/payroll" },
          { label: "Salary Structures" },
        ]}
        actions={
          <Button size="sm" onClick={handleOpenCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Configure Salary Structure
          </Button>
        }
      />

      <FinanceSubNav section="payroll" />

      {companyStructures.length === 0 ? (
        <EmptyState
          title="No salary structures defined"
          description="Assign fixed, daily, hourly, task, commission, bonus, or combined compensation structures per employee."
          actionLabel="Configure Salary Structure"
          onAction={handleOpenCreate}
        />
      ) : (
        <DataTable
          data={companyStructures}
          columns={columns}
          getRowId={(r) => r.id}
          searchPlaceholder="Search salary model..."
        />
      )}

      <FormDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        title="Assign / Revise Salary Structure"
        description="Preserves prior active structures with an effectiveTo date."
        submitLabel="Save Structure"
        onSubmit={handleSubmit}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput
            label="Employee"
            value={membershipId}
            onChange={(e) => setMembershipId(e.target.value)}
            options={companyStaff.map((s) => ({
              value: s.id,
              label: `${s.name} — ${s.role}`,
            }))}
            required
          />
          <SelectInput
            label="Salary Type"
            value={salaryType}
            onChange={(e) => setSalaryType(e.target.value as SalaryType)}
            options={SALARY_TYPES.map((t) => ({ value: t, label: t }))}
          />
          <NumberInput
            label="Monthly Base Amount"
            value={baseAmount}
            min={0}
            step="0.01"
            onChange={(e) => setBaseAmount(e.target.value)}
          />
          <DatePickerInput
            label="Effective From"
            value={effectiveFrom}
            onChange={(e) => setEffectiveFrom(e.target.value)}
            required
          />
          <NumberInput
            label="Daily Wage Rate (Optional)"
            value={dailyRate}
            min={0}
            step="0.01"
            onChange={(e) => setDailyRate(e.target.value)}
          />
          <NumberInput
            label="Hourly Rate (Optional)"
            value={hourlyRate}
            min={0}
            step="0.01"
            onChange={(e) => setHourlyRate(e.target.value)}
          />
        </div>
      </FormDialog>
    </div>
  )
}
