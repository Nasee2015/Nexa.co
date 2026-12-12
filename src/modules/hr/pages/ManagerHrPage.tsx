import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  AlertTriangle,
  CalendarX,
  Check,
  Clock,
  Edit3,
  Timer,
  Users,
  X,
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
import { useAuth } from "@/hooks/use-auth"
import { useCrm } from "@/hooks/use-crm"
import { useHr } from "@/hooks/use-hr"
import { useToast } from "@/hooks/use-toast"
import { aggregateWorkingHours, formatMinutesAsHours } from "@/services/hr"
import { HrSubNav } from "../components/HrSubNav"

export const ManagerHrPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { user } = useAuth()
  const { staff } = useCrm()
  const {
    attendanceRecords,
    regularizations,
    leaveRequests,
    leaveTypes,
    reviewLeave,
    reviewRegularization,
  } = useHr()
  const { success, error: toastError } = useToast()

  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === activeCompany.id && s.isActiveMember),
    [staff, activeCompany.id]
  )
  const [reviewerIdState, setReviewerIdState] = React.useState("")
  const selectedReviewer =
    companyStaff.find((s) => s.id === reviewerIdState) ?? null
  const reviewerId = selectedReviewer?.id ?? user?.id ?? "adm-01"
  const reviewerName =
    selectedReviewer?.name ?? user?.name ?? "HR Manager"

  const [todayDate] = React.useState(() => new Date().toISOString().slice(0, 10))

  const companyAttendance = attendanceRecords.filter(
    (a) => a.companyId === activeCompany.id
  )
  const absentRecords = companyAttendance.filter((a) => a.status === "Absent")
  const lateRecords = companyAttendance.filter((a) => a.isLateArrival)
  const pendingLeaves = leaveRequests.filter(
    (lr) => lr.companyId === activeCompany.id && lr.status === "Pending"
  )
  const pendingRegularizations = regularizations.filter(
    (r) => r.companyId === activeCompany.id && r.status === "Pending"
  )

  const refDate = React.useMemo(() => {
    let maxDate = ""
    for (const a of attendanceRecords) {
      if (a.companyId === activeCompany.id && a.attendanceDate > maxDate) {
        maxDate = a.attendanceDate
      }
    }
    return maxDate || todayDate
  }, [attendanceRecords, activeCompany.id, todayDate])

  const teamWorkingHours = companyStaff.map((member) => ({
    member,
    agg: aggregateWorkingHours(
      attendanceRecords,
      activeCompany.id,
      member.id,
      refDate
    ),
  }))

  const handleLeaveDecision = (
    requestId: string,
    decision: "Approved" | "Rejected"
  ) => {
    try {
      reviewLeave({
        companyId: activeCompany.id,
        requestId,
        decision,
        approverId: reviewerId,
        approverName: reviewerName,
        notes: `${decision} by ${reviewerName}`,
      })
      success(`Leave ${decision}`, "Leave balance and calendar updated.")
    } catch (err) {
      toastError(
        "Leave Action Blocked",
        err instanceof Error ? err.message : "Unable to update leave."
      )
    }
  }

  const handleRegDecision = (
    requestId: string,
    decision: "Approved" | "Rejected"
  ) => {
    try {
      reviewRegularization({
        companyId: activeCompany.id,
        requestId,
        decision,
        reviewerId,
        reviewerName,
      })
      success(
        `Correction ${decision}`,
        "Immutable attendance_edits history recorded."
      )
    } catch (err) {
      toastError(
        "Correction Blocked",
        err instanceof Error ? err.message : "Unable to process correction."
      )
    }
  }

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Manager Attendance & Leave Approvals"
        description={`Review team attendance, absent/late alerts, pending leave requests, attendance corrections, and working hours report in ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "HR", href: "/hr" },
          { label: "Manager View" },
        ]}
        actions={
          <div className="w-56">
            <SelectInput
              aria-label="Acting manager approver"
              value={reviewerIdState}
              onChange={(e) => setReviewerIdState(e.target.value)}
              placeholder={`Default (${user?.name ?? "Admin"})`}
              options={companyStaff.map((s) => ({
                label: `Act as: ${s.name}`,
                value: s.id,
              }))}
            />
          </div>
        }
      />

      <HrSubNav />

      {/* Team Alerts KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Absent Employees
            </CardTitle>
            <CalendarX className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{absentRecords.length}</div>
            <p className="text-[11px] text-muted-foreground">Recorded absences</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Late Arrivals
            </CardTitle>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{lateRecords.length}</div>
            <p className="text-[11px] text-muted-foreground">Past shift grace</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Pending Leave Requests
            </CardTitle>
            <Clock className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{pendingLeaves.length}</div>
            <p className="text-[11px] text-muted-foreground">Awaiting review</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Attendance Corrections
            </CardTitle>
            <Edit3 className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {pendingRegularizations.length}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Regularization queue
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Pending Leave Requests & Attendance Corrections */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Pending Leave Requests ({pendingLeaves.length})
            </CardTitle>
            <CardDescription>
              Approvals automatically deduct leave_balances and append audit
              ledger entries
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {pendingLeaves.length === 0 ? (
              <EmptyState
                icon={Clock}
                title="No pending leave requests"
                description="All team leave requests have been reviewed."
              />
            ) : (
              pendingLeaves.map((lr) => {
                const emp = companyStaff.find((s) => s.id === lr.membershipId)
                const lt = leaveTypes.find((t) => t.id === lr.leaveTypeId)
                return (
                  <div
                    key={lr.id}
                    className="rounded-md border border-border p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground">
                        {emp?.name ?? lr.membershipId} — {lt?.name ?? "Leave"}
                      </span>
                      <Badge variant="warning">
                        {lr.totalDays} day{lr.totalDays === 1 ? "" : "s"}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      {lr.startDate} → {lr.endDate}
                      {lr.isHalfDay ? ` (${lr.halfDayPeriod})` : ""} •{" "}
                      {lr.reason}
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleLeaveDecision(lr.id, "Approved")}
                      >
                        <Check className="mr-1 h-3.5 w-3.5" />
                        Approve
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleLeaveDecision(lr.id, "Rejected")}
                      >
                        <X className="mr-1 h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </div>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Attendance Corrections ({pendingRegularizations.length})
            </CardTitle>
            <CardDescription>
              Regularizations log old_values &amp; new_values into
              attendance_edits
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {pendingRegularizations.length === 0 ? (
              <EmptyState
                icon={Edit3}
                title="No pending corrections"
                description="Team attendance punches are verified."
              />
            ) : (
              pendingRegularizations.map((reg) => {
                const emp = companyStaff.find((s) => s.id === reg.membershipId)
                return (
                  <div
                    key={reg.id}
                    className="rounded-md border border-border p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground">
                        {emp?.name ?? reg.membershipId} — {reg.attendanceDate}
                      </span>
                      <Badge variant="outline">
                        {reg.requestedCheckIn.slice(11, 16)}Z →{" "}
                        {reg.requestedCheckOut.slice(11, 16)}Z
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">{reg.reason}</p>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleRegDecision(reg.id, "Approved")}
                      >
                        Approve Correction
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleRegDecision(reg.id, "Rejected")}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Team Attendance & Working Hours Report */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              <span>Team Attendance Log</span>
            </CardTitle>
            <CardDescription>
              Recent daily logs, late arrivals, absences, and missing checkouts
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {companyAttendance.map((rec) => {
              const emp = companyStaff.find((s) => s.id === rec.membershipId)
              return (
                <div
                  key={rec.id}
                  className="flex items-center justify-between rounded-md border border-border p-2.5"
                >
                  <div>
                    <p className="font-semibold text-foreground">
                      {emp?.name ?? rec.membershipId} • {rec.attendanceDate}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {rec.entryMethod} •{" "}
                      {formatMinutesAsHours(rec.totalWorkingMinutes)}
                      {rec.overtimeMinutes > 0
                        ? ` (+${rec.overtimeMinutes}m OT)`
                        : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {rec.isLateArrival && <Badge variant="warning">Late</Badge>}
                    {rec.hasMissingCheckout && (
                      <Badge variant="destructive">Missing Out</Badge>
                    )}
                    <Badge variant="secondary">{rec.status}</Badge>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Timer className="h-4 w-4 text-blue-500" />
              <span>Working Hours Report (Ref {refDate})</span>
            </CardTitle>
            <CardDescription>
              Daily, weekly, and monthly working hours &amp; overtime per
              employee
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {teamWorkingHours.map(({ member, agg }) => (
              <div
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
              >
                <div>
                  <p className="font-semibold text-foreground">{member.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Daily {formatMinutesAsHours(agg.dailyMinutes)} • Weekly{" "}
                    {formatMinutesAsHours(agg.weeklyMinutes)} • Monthly{" "}
                    {formatMinutesAsHours(agg.monthlyMinutes)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant="outline">
                    OT {formatMinutesAsHours(agg.overtimeMinutes)}
                  </Badge>
                  {agg.lateCount > 0 && (
                    <Badge variant="warning">{agg.lateCount} late</Badge>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
