import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  AlertTriangle,
  CalendarPlus,
  Clock,
  Edit3,
  LogIn,
  LogOut,
  Timer,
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
import { EmptyState, PageHeading } from "@/components/common"
import { SelectInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { useHr } from "@/hooks/use-hr"
import { useToast } from "@/hooks/use-toast"
import { aggregateWorkingHours, formatMinutesAsHours } from "@/services/hr"
import { ApplyLeaveDialog } from "../components/ApplyLeaveDialog"
import { HrSubNav } from "../components/HrSubNav"
import { RegularizationDialog } from "../components/RegularizationDialog"

export const EmployeeHrPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff } = useCrm()
  const {
    attendanceRecords,
    attendanceSessions,
    regularizations,
    leaveTypes,
    leaveBalances,
    leaveRequests,
    clockIn,
    clockOut,
  } = useHr()
  const { success, error: toastError } = useToast()

  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === activeCompany.id && s.isActiveMember),
    [staff, activeCompany.id]
  )
  const defaultEmp =
    companyStaff.find((s) => !s.role.toLowerCase().includes("lead")) ??
    companyStaff[0]

  const [selectedEmpIdState, setSelectedEmpIdState] = React.useState("")
  const selectedEmp =
    companyStaff.find((s) => s.id === selectedEmpIdState) ?? defaultEmp

  const [isApplyLeaveOpen, setIsApplyLeaveOpen] = React.useState(false)
  const [regDate, setRegDate] = React.useState<string | undefined>()
  const [isRegOpen, setIsRegOpen] = React.useState(false)

  const [todayDate] = React.useState(() => new Date().toISOString().slice(0, 10))

  const myAttendance = React.useMemo(
    () =>
      selectedEmp
        ? attendanceRecords
            .filter(
              (a) =>
                a.companyId === activeCompany.id &&
                a.membershipId === selectedEmp.id
            )
            .sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate))
        : [],
    [attendanceRecords, activeCompany.id, selectedEmp]
  )

  const myAttIds = React.useMemo(
    () => new Set(myAttendance.map((a) => a.id)),
    [myAttendance]
  )
  const hasOpenSession = attendanceSessions.some(
    (s) =>
      s.companyId === activeCompany.id &&
      myAttIds.has(s.attendanceId) &&
      !s.checkOut
  )

  const refAggDate = myAttendance[0]?.attendanceDate ?? todayDate
  const workingSummary = React.useMemo(
    () =>
      selectedEmp
        ? aggregateWorkingHours(
            attendanceRecords,
            activeCompany.id,
            selectedEmp.id,
            refAggDate
          )
        : {
            dailyMinutes: 0,
            weeklyMinutes: 0,
            monthlyMinutes: 0,
            overtimeMinutes: 0,
            lateCount: 0,
            earlyDepartureCount: 0,
            missingCheckoutCount: 0,
          },
    [attendanceRecords, activeCompany.id, selectedEmp, refAggDate]
  )

  const myBalances = selectedEmp
    ? leaveBalances.filter(
        (b) =>
          b.companyId === activeCompany.id && b.membershipId === selectedEmp.id
      )
    : []
  const myLeaveRequests = selectedEmp
    ? leaveRequests.filter(
        (r) =>
          r.companyId === activeCompany.id && r.membershipId === selectedEmp.id
      )
    : []
  const myRegularizations = selectedEmp
    ? regularizations.filter(
        (r) =>
          r.companyId === activeCompany.id && r.membershipId === selectedEmp.id
      )
    : []

  const handleClockIn = () => {
    if (!selectedEmp) return
    try {
      clockIn(activeCompany.id, selectedEmp.id)
      success("Checked In", `Started attendance session for ${selectedEmp.name}.`)
    } catch (err) {
      toastError(
        "Check-In Blocked",
        err instanceof Error ? err.message : "Unable to check in."
      )
    }
  }

  const handleClockOut = () => {
    if (!selectedEmp) return
    try {
      const sess = clockOut(activeCompany.id, selectedEmp.id)
      success(
        "Checked Out",
        `Session closed (${sess.totalMinutes} minutes logged).`
      )
    } catch (err) {
      toastError(
        "Check-Out Blocked",
        err instanceof Error ? err.message : "Unable to check out."
      )
    }
  }

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="HR, Attendance & Leave Workspace"
        description={`Multi-session check-in/out, working hours tracking, attendance corrections, and leave applications in ${activeCompany.name}.`}
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "HR" }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {companyStaff.length > 0 && (
              <div className="w-56">
                <SelectInput
                  aria-label="Preview employee HR portal"
                  value={selectedEmp?.id ?? ""}
                  onChange={(e) => setSelectedEmpIdState(e.target.value)}
                  options={companyStaff.map((s) => ({
                    label: `${s.name} (${s.role})`,
                    value: s.id,
                  }))}
                />
              </div>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setRegDate(undefined)
                setIsRegOpen(true)
              }}
            >
              <Edit3 className="mr-1.5 h-4 w-4" />
              Correction
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setIsApplyLeaveOpen(true)}
            >
              <CalendarPlus className="mr-1.5 h-4 w-4" />
              Apply Leave
            </Button>
          </div>
        }
      />

      <HrSubNav />

      {/* Check-In / Check-Out Bar & Working Hours KPIs */}
      <Card>
        <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
          <div className="space-y-1 text-xs">
            <p className="text-sm font-semibold text-foreground">
              {selectedEmp?.name ?? "Employee"} — Live Session Clock
            </p>
            <p className="text-muted-foreground">
              {hasOpenSession
                ? "Active open session running. Check out before starting another session."
                : "No open session currently running. You can start multiple sessions per day."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!selectedEmp || hasOpenSession}
              onClick={handleClockIn}
            >
              <LogIn className="mr-1.5 h-4 w-4" />
              Check In
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!selectedEmp || !hasOpenSession}
              onClick={handleClockOut}
            >
              <LogOut className="mr-1.5 h-4 w-4" />
              Check Out
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Latest Day Hours
            </CardTitle>
            <Clock className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatMinutesAsHours(workingSummary.dailyMinutes)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {refAggDate} • Sum of sessions
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Weekly Working Hours
            </CardTitle>
            <Timer className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatMinutesAsHours(workingSummary.weeklyMinutes)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Overtime: {formatMinutesAsHours(workingSummary.overtimeMinutes)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Monthly Working Hours
            </CardTitle>
            <Clock className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatMinutesAsHours(workingSummary.monthlyMinutes)}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Late: {workingSummary.lateCount} • Early:{" "}
              {workingSummary.earlyDepartureCount}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Missing Checkouts
            </CardTitle>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {workingSummary.missingCheckoutCount}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Flagged for checkout or correction
            </p>
          </CardContent>
        </Card>
      </div>

      {/* My Attendance Sessions & My Leave Balance */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              My Attendance &amp; Sessions ({myAttendance.length})
            </CardTitle>
            <CardDescription>
              Multiple daily sessions summed automatically; missing checkouts
              highlighted
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {myAttendance.length === 0 ? (
              <EmptyState
                icon={Clock}
                title="No attendance records"
                description="Click Check In above to log today's first session."
              />
            ) : (
              myAttendance.map((rec) => {
                const daySessions = attendanceSessions.filter(
                  (s) => s.attendanceId === rec.id
                )
                return (
                  <div
                    key={rec.id}
                    className="rounded-md border border-border p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground">
                          {rec.attendanceDate}
                        </span>
                        <Badge variant="outline">{rec.status}</Badge>
                        {rec.isLateArrival && (
                          <Badge variant="warning">Late</Badge>
                        )}
                        {rec.hasMissingCheckout && (
                          <Badge variant="destructive">Missing Checkout</Badge>
                        )}
                      </div>
                      <span className="font-bold">
                        {formatMinutesAsHours(rec.totalWorkingMinutes)}
                      </span>
                    </div>

                    <div className="space-y-1 text-[11px] text-muted-foreground">
                      {daySessions.map((s, idx) => (
                        <p key={s.id}>
                          • Session {idx + 1}:{" "}
                          {new Date(s.checkIn).toISOString().slice(11, 16)}Z →{" "}
                          {s.checkOut
                            ? `${new Date(s.checkOut).toISOString().slice(11, 16)}Z (${s.totalMinutes}m)`
                            : "Open (Pending Check-Out)"}
                        </p>
                      ))}
                    </div>

                    {rec.hasMissingCheckout && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRegDate(rec.attendanceDate)
                          setIsRegOpen(true)
                        }}
                      >
                        Request Regularization
                      </Button>
                    )}
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                My Leave Balance (2026)
              </CardTitle>
              <CardDescription>
                Allocated, used, and remaining paid leave entitlements
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {myBalances.length === 0 ? (
                <p className="text-muted-foreground">
                  No allocated leave balances for this employee yet.
                </p>
              ) : (
                myBalances.map((bal) => {
                  const lt = leaveTypes.find((t) => t.id === bal.leaveTypeId)
                  return (
                    <div
                      key={bal.id}
                      className="flex items-center justify-between rounded-md border border-border p-3"
                    >
                      <div>
                        <p className="font-semibold text-foreground">
                          {lt?.name ?? "Leave Type"}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Allocated {bal.allocatedDays} • Used {bal.usedDays}
                        </p>
                      </div>
                      <Badge variant="success">
                        {bal.remainingDays} days left
                      </Badge>
                    </div>
                  )
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Leave &amp; Correction History
              </CardTitle>
              <CardDescription>
                Track pending approvals, half-day leaves, and corrections
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {myLeaveRequests.map((lr) => {
                const lt = leaveTypes.find((t) => t.id === lr.leaveTypeId)
                return (
                  <div
                    key={lr.id}
                    className="flex items-center justify-between rounded-md border border-border p-2.5"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        {lt?.name ?? "Leave"} ({lr.totalDays}d
                        {lr.isHalfDay ? ` • ${lr.halfDayPeriod}` : ""})
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {lr.startDate} → {lr.endDate} • {lr.reason}
                      </p>
                    </div>
                    <Badge
                      variant={
                        lr.status === "Approved"
                          ? "success"
                          : lr.status === "Pending"
                            ? "warning"
                            : "secondary"
                      }
                    >
                      {lr.status}
                    </Badge>
                  </div>
                )
              })}
              {myRegularizations.map((reg) => (
                <div
                  key={reg.id}
                  className="flex items-center justify-between rounded-md border border-border bg-muted/20 p-2.5"
                >
                  <div>
                    <p className="font-semibold text-foreground">
                      Correction: {reg.attendanceDate}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {reg.reason}
                    </p>
                  </div>
                  <Badge
                    variant={
                      reg.status === "Approved"
                        ? "success"
                        : reg.status === "Pending"
                          ? "warning"
                          : "secondary"
                    }
                  >
                    {reg.status}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {selectedEmp && (
        <>
          <ApplyLeaveDialog
            open={isApplyLeaveOpen}
            onOpenChange={setIsApplyLeaveOpen}
            companyId={activeCompany.id}
            membershipId={selectedEmp.id}
            employeeName={selectedEmp.name}
          />
          <RegularizationDialog
            open={isRegOpen}
            onOpenChange={setIsRegOpen}
            companyId={activeCompany.id}
            membershipId={selectedEmp.id}
            employeeName={selectedEmp.name}
            presetDate={regDate}
          />
        </>
      )}
    </div>
  )
}
