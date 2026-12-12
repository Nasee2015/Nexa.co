import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  Building2,
  Calendar,
  FileText,
  History,
  Plus,
  Settings,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { PageHeading } from "@/components/common"
import { DatePickerInput, NumberInput, TextInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { useHr } from "@/hooks/use-hr"
import { useToast } from "@/hooks/use-toast"
import { aggregateWorkingHours, formatMinutesAsHours } from "@/services/hr"
import { HrSubNav } from "../components/HrSubNav"

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
]

export const AdminHrPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff } = useCrm()
  const {
    workingDays,
    holidays,
    attendanceRecords,
    attendanceEdits,
    leavePolicies,
    leaveTypes,
    leaveRequests,
    leaveBalanceTxs,
    toggleWorkingDay,
    addHoliday,
    updateLeavePolicyLimits,
  } = useHr()
  const { success, error: toastError } = useToast()

  const [newHolidayDate, setNewHolidayDate] = React.useState("2026-12-31")
  const [newHolidayName, setNewHolidayName] = React.useState("")

  const companyStaff = staff.filter(
    (s) => s.companyId === activeCompany.id && s.isActiveMember
  )
  const companyWorkingDays = workingDays
    .filter((w) => w.companyId === activeCompany.id)
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
  const companyHolidays = holidays.filter(
    (h) => h.companyId === activeCompany.id
  )
  const companyAttendance = attendanceRecords.filter(
    (a) => a.companyId === activeCompany.id
  )
  const companyEdits = attendanceEdits.filter(
    (e) => e.companyId === activeCompany.id
  )
  const companyLeavePolicies = leavePolicies.filter(
    (p) => p.companyId === activeCompany.id
  )
  const companyLeaveTypes = leaveTypes.filter(
    (t) => t.companyId === activeCompany.id
  )
  const companyLeaveReqs = leaveRequests.filter(
    (r) => r.companyId === activeCompany.id
  )
  const companyLeaveTxs = leaveBalanceTxs.filter(
    (t) => t.companyId === activeCompany.id
  )

  const [todayDate] = React.useState(() => new Date().toISOString().slice(0, 10))
  const refDate =
    companyAttendance.length > 0
      ? [...companyAttendance].sort((a, b) =>
          b.attendanceDate.localeCompare(a.attendanceDate)
        )[0].attendanceDate
      : todayDate

  const presentCount = companyAttendance.filter(
    (a) => a.status === "Present"
  ).length
  const totalMonthlyMinutes = companyStaff.reduce(
    (sum, m) =>
      sum +
      aggregateWorkingHours(
        attendanceRecords,
        activeCompany.id,
        m.id,
        refDate
      ).monthlyMinutes,
    0
  )
  const approvedLeaveDays = companyLeaveReqs
    .filter((r) => r.status === "Approved")
    .reduce((sum, r) => sum + r.totalDays, 0)

  const activePolicy = companyLeavePolicies[0]
  const [annualLimitInput, setAnnualLimitInput] = React.useState(
    String(activePolicy?.annualLeaveLimit ?? 24)
  )
  const [monthlyLimitInput, setMonthlyLimitInput] = React.useState(
    String(activePolicy?.monthlyLeaveLimit ?? 3)
  )
  const [prevCid, setPrevCid] = React.useState(activeCompany.id)
  if (prevCid !== activeCompany.id) {
    setPrevCid(activeCompany.id)
    setAnnualLimitInput(String(activePolicy?.annualLeaveLimit ?? 24))
    setMonthlyLimitInput(String(activePolicy?.monthlyLeaveLimit ?? 3))
  }

  const handleAddHoliday = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newHolidayName.trim()) {
      toastError("Missing Name", "Enter a holiday name.")
      return
    }
    try {
      addHoliday(activeCompany.id, newHolidayDate, newHolidayName)
      setNewHolidayName("")
      success("Holiday Added", `${newHolidayName} added to company calendar.`)
    } catch (err) {
      toastError(
        "Unable to add holiday",
        err instanceof Error ? err.message : "Failed to add holiday."
      )
    }
  }

  const handleSavePolicy = (e: React.FormEvent) => {
    e.preventDefault()
    if (!activePolicy) return
    updateLeavePolicyLimits(
      activeCompany.id,
      activePolicy.id,
      Number.parseFloat(annualLimitInput || "0") || 0,
      Number.parseFloat(monthlyLimitInput || "0") || 0
    )
    success(
      "Leave Policy Updated",
      "Updated monthly and annual leave policy caps."
    )
  }

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="CEO / Admin HR Overview & Settings"
        description={`Company-wide attendance metrics, monthly hours, leave reports, working calendar, holidays, and policy configuration for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "HR", href: "/hr" },
          { label: "CEO / Admin" },
        ]}
      />

      <HrSubNav />

      {/* Company Attendance Overview KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Present Logs
            </CardTitle>
            <Building2 className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{presentCount}</div>
            <p className="text-[11px] text-muted-foreground">
              Out of {companyAttendance.length} attendance entries
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Monthly Hours (Company)
            </CardTitle>
            <Calendar className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatMinutesAsHours(totalMonthlyMinutes)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Across {companyStaff.length} staff
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Approved Leave Days
            </CardTitle>
            <FileText className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{approvedLeaveDays}</div>
            <p className="text-[11px] text-muted-foreground">
              Excludes holidays &amp; weekly offs
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Company Holidays
            </CardTitle>
            <Settings className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{companyHolidays.length}</div>
            <p className="text-[11px] text-muted-foreground">
              Configured calendar dates
            </p>
          </CardContent>
        </Card>
      </div>

      {/* HR Settings: Working Calendar & Company Holidays */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Company Working Days &amp; Weekly Offs
            </CardTitle>
            <CardDescription>
              Toggle weekly off days (used by attendance &amp; leave day
              calculations)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {companyWorkingDays.map((day) => (
              <div
                key={day.id}
                className="flex items-center justify-between rounded-md border border-border p-2.5"
              >
                <div>
                  <span className="font-semibold text-foreground">
                    {DAY_NAMES[day.dayOfWeek]}
                  </span>
                  <span className="ml-2 text-muted-foreground">
                    {day.isWorkingDay
                      ? `${day.defaultStartTime}–${day.defaultEndTime} (${day.expectedMinutes / 60}h)`
                      : "Weekly Off"}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={day.isWorkingDay ? "default" : "outline"}
                  onClick={() =>
                    toggleWorkingDay(activeCompany.id, day.dayOfWeek)
                  }
                >
                  {day.isWorkingDay ? "Working Day" : "Weekly Off"}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Company Holidays</CardTitle>
            <CardDescription>
              Holidays are excluded from leave day deductions automatically
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <form
              onSubmit={handleAddHoliday}
              className="grid grid-cols-1 gap-2 sm:grid-cols-3 items-end"
            >
              <DatePickerInput
                label="Holiday Date"
                value={newHolidayDate}
                onChange={(e) => setNewHolidayDate(e.target.value)}
              />
              <TextInput
                label="Holiday Name"
                placeholder="e.g., Founders Day"
                value={newHolidayName}
                onChange={(e) => setNewHolidayName(e.target.value)}
              />
              <Button type="submit" size="sm" className="gap-1">
                <Plus className="h-4 w-4" />
                Add Holiday
              </Button>
            </form>

            <div className="space-y-2">
              {companyHolidays.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-md border border-border p-2.5"
                >
                  <span className="font-semibold text-foreground">
                    {h.name}
                  </span>
                  <Badge variant="outline">{h.holidayDate}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Leave Policy Config, Leave Reports & Immutable Attendance Edits */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Leave Policies &amp; Leave Types
            </CardTitle>
            <CardDescription>
              Configurable annual &amp; monthly limits plus company leave types
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            {activePolicy && (
              <form
                onSubmit={handleSavePolicy}
                className="grid grid-cols-1 gap-3 sm:grid-cols-3 items-end rounded-md border border-border p-3"
              >
                <NumberInput
                  label="Annual Limit (Days)"
                  min="0"
                  step="1"
                  value={annualLimitInput}
                  onChange={(e) => setAnnualLimitInput(e.target.value)}
                />
                <NumberInput
                  label="Monthly Limit (Days)"
                  min="0"
                  step="0.5"
                  value={monthlyLimitInput}
                  onChange={(e) => setMonthlyLimitInput(e.target.value)}
                />
                <Button type="submit" size="sm">
                  Save Policy
                </Button>
              </form>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {companyLeaveTypes.map((lt) => (
                <div
                  key={lt.id}
                  className="flex items-center justify-between rounded-md border border-border p-2.5"
                >
                  <span className="font-semibold">{lt.name}</span>
                  <Badge variant={lt.isPaid ? "info" : "secondary"}>
                    {lt.isPaid ? `Paid (${lt.annualLimit}d/yr)` : "Unpaid"}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4 text-primary" />
              <span>Attendance Edits &amp; Leave Balance Ledger</span>
            </CardTitle>
            <CardDescription>
              Immutable audit trail of attendance corrections and leave ledger
              transactions
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {companyEdits.map((ed) => (
              <div
                key={ed.id}
                className="rounded-md border border-border bg-muted/20 p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    Attendance Edit ({ed.updatedByName})
                  </span>
                  <Badge variant="outline">Audited</Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Old: {ed.oldValues} → New: {ed.newValues}
                </p>
              </div>
            ))}
            {companyLeaveTxs.slice(0, 4).map((lbt) => (
              <div
                key={lbt.id}
                className="flex items-center justify-between rounded-md border border-border p-2.5"
              >
                <div>
                  <p className="font-semibold">{lbt.reason}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {lbt.transactionType} • {lbt.createdByName}
                  </p>
                </div>
                <Badge variant="outline">
                  {lbt.days > 0 ? `+${lbt.days}` : lbt.days}d
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
