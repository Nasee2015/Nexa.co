import * as React from "react"
import {
  initialAttendanceEdits,
  initialAttendanceRecords,
  initialAttendanceSessions,
  initialEmployeeSchedules,
  initialHolidays,
  initialLeaveBalanceTransactions,
  initialLeaveBalances,
  initialLeavePolicies,
  initialLeavePolicyAssignments,
  initialLeaveRequests,
  initialLeaveTypes,
  initialRegularizationRequests,
  initialWorkingDays,
} from "@/config/hr-demo"
import { useCrm } from "@/hooks/use-crm"
import {
  calculateLeaveWorkingDays,
  hasOverlappingLeave,
  hasOverlappingSession,
  recalculateAttendanceFromSessions,
} from "@/services/hr"
import type {
  AttendanceEditRecord,
  AttendanceEntryMethod,
  AttendanceRecord,
  AttendanceRegularizationRecord,
  AttendanceSessionRecord,
  CompanyHolidayRecord,
  CompanyWorkingDayRecord,
  LeaveBalanceRecord,
  LeaveBalanceTransactionRecord,
  LeaveRequestRecord,
} from "@/types/hr"
import {
  HrContext,
  type HrContextValue,
  type SubmitLeaveInput,
  type SubmitRegularizationInput,
} from "./hr-context"

export interface HrProviderProps {
  children: React.ReactNode
}

export const HrProvider: React.FC<HrProviderProps> = ({ children }) => {
  const { staff } = useCrm()

  const [workingDays, setWorkingDays] =
    React.useState<CompanyWorkingDayRecord[]>(initialWorkingDays)
  const [holidays, setHolidays] =
    React.useState<CompanyHolidayRecord[]>(initialHolidays)
  const [schedules] = React.useState(initialEmployeeSchedules)
  const [attendanceRecords, setAttendanceRecords] = React.useState<
    AttendanceRecord[]
  >(initialAttendanceRecords)
  const [attendanceSessions, setAttendanceSessions] = React.useState<
    AttendanceSessionRecord[]
  >(initialAttendanceSessions)
  const [attendanceEdits, setAttendanceEdits] = React.useState<
    AttendanceEditRecord[]
  >(initialAttendanceEdits)
  const [regularizations, setRegularizations] = React.useState<
    AttendanceRegularizationRecord[]
  >(initialRegularizationRequests)
  const [leavePolicies, setLeavePolicies] = React.useState(initialLeavePolicies)
  const [leaveTypes] = React.useState(initialLeaveTypes)
  const [policyAssignments] = React.useState(initialLeavePolicyAssignments)
  const [leaveBalances, setLeaveBalances] =
    React.useState<LeaveBalanceRecord[]>(initialLeaveBalances)
  const [leaveBalanceTxs, setLeaveBalanceTxs] = React.useState<
    LeaveBalanceTransactionRecord[]
  >(initialLeaveBalanceTransactions)
  const [leaveRequests, setLeaveRequests] =
    React.useState<LeaveRequestRecord[]>(initialLeaveRequests)

  const assertActiveMember = React.useCallback(
    (companyId: string, membershipId: string) => {
      const ok = staff.some(
        (m) =>
          m.id === membershipId && m.companyId === companyId && m.isActiveMember
      )
      if (!ok) {
        throw new Error(
          "Employee does not hold an active membership in the active company."
        )
      }
    },
    [staff]
  )

  const syncParentAttendance = React.useCallback(
    (
      companyId: string,
      membershipId: string,
      attendanceId: string,
      attendanceDate: string,
      nextSessions: AttendanceSessionRecord[],
      entryMethodOverride?: AttendanceEntryMethod
    ) => {
      const attSessions = nextSessions.filter(
        (s) => s.attendanceId === attendanceId && s.companyId === companyId
      )
      const dow = new Date(`${attendanceDate}T00:00:00Z`).getUTCDay()
      const dayCfg = workingDays.find(
        (w) => w.companyId === companyId && w.dayOfWeek === dow
      )
      const empSched = schedules.find(
        (sc) =>
          sc.companyId === companyId &&
          sc.membershipId === membershipId &&
          sc.effectiveFrom <= attendanceDate &&
          (!sc.effectiveTo || sc.effectiveTo >= attendanceDate)
      )

      const metrics = recalculateAttendanceFromSessions({
        sessions: attSessions,
        expectedStartTime: empSched?.startTime ?? dayCfg?.defaultStartTime,
        expectedEndTime: empSched?.endTime ?? dayCfg?.defaultEndTime,
        expectedMinutes:
          empSched?.expectedDailyMinutes ?? dayCfg?.expectedMinutes,
        graceMinutes: dayCfg?.graceMinutes,
        overtimeEnabled:
          (dayCfg?.overtimeEnabled ?? false) ||
          (empSched?.overtimeEligible ?? false),
        overtimeThresholdMinutes: dayCfg?.overtimeThresholdMinutes,
      })

      const now = new Date().toISOString()
      setAttendanceRecords((prev) =>
        prev.map((ar) =>
          ar.id === attendanceId
            ? {
                ...ar,
                checkIn: metrics.firstCheckIn,
                checkOut: metrics.lastCheckOut,
                totalWorkingMinutes: metrics.totalWorkingMinutes,
                overtimeMinutes: metrics.overtimeMinutes,
                isLateArrival: metrics.isLateArrival,
                isEarlyDeparture: metrics.isEarlyDeparture,
                hasMissingCheckout: metrics.hasMissingCheckout,
                status: "Present",
                entryMethod: entryMethodOverride ?? ar.entryMethod,
                updatedAt: now,
              }
            : ar
        )
      )
    },
    [workingDays, schedules]
  )

  const clockIn = React.useCallback(
    (
      companyId: string,
      membershipId: string,
      atIso: string = new Date().toISOString(),
      entryMethod: AttendanceEntryMethod = "Web Clock"
    ): AttendanceSessionRecord => {
      assertActiveMember(companyId, membershipId)
      const attDate = atIso.slice(0, 10)
      const now = new Date().toISOString()

      let existingRec = attendanceRecords.find(
        (ar) =>
          ar.companyId === companyId &&
          ar.membershipId === membershipId &&
          ar.attendanceDate === attDate
      )

      let attendanceId = existingRec?.id
      if (!attendanceId) {
        attendanceId = `att-${Date.now().toString(36)}`
        existingRec = {
          id: attendanceId,
          companyId,
          membershipId,
          attendanceDate: attDate,
          checkIn: atIso,
          checkOut: null,
          totalWorkingMinutes: 0,
          overtimeMinutes: 0,
          isLateArrival: false,
          isEarlyDeparture: false,
          hasMissingCheckout: true,
          status: "Present",
          entryMethod,
          createdAt: now,
          updatedAt: now,
        }
        setAttendanceRecords((prev) => [existingRec!, ...prev])
      }

      if (
        hasOverlappingSession(attendanceSessions, attendanceId, atIso, null)
      ) {
        throw new Error(
          "An active open session or overlapping check-in already exists for this date."
        )
      }

      const createdSession: AttendanceSessionRecord = {
        id: `as-${Date.now().toString(36)}`,
        companyId,
        attendanceId,
        checkIn: atIso,
        checkOut: null,
        totalMinutes: 0,
        createdAt: now,
      }

      const nextSessions = [...attendanceSessions, createdSession]
      setAttendanceSessions(nextSessions)
      syncParentAttendance(
        companyId,
        membershipId,
        attendanceId,
        attDate,
        nextSessions,
        entryMethod
      )
      return createdSession
    },
    [
      assertActiveMember,
      attendanceRecords,
      attendanceSessions,
      syncParentAttendance,
    ]
  )

  const clockOut = React.useCallback(
    (
      companyId: string,
      membershipId: string,
      atIso: string = new Date().toISOString()
    ): AttendanceSessionRecord => {
      assertActiveMember(companyId, membershipId)

      const memberAttIds = new Set(
        attendanceRecords
          .filter(
            (ar) =>
              ar.companyId === companyId && ar.membershipId === membershipId
          )
          .map((ar) => ar.id)
      )

      const openSession = [...attendanceSessions]
        .filter(
          (s) =>
            s.companyId === companyId &&
            memberAttIds.has(s.attendanceId) &&
            !s.checkOut
        )
        .sort((a, b) => Date.parse(b.checkIn) - Date.parse(a.checkIn))[0]

      if (!openSession) {
        throw new Error("No open check-in session found to check out.")
      }

      const inTs = Date.parse(openSession.checkIn)
      const outTs = Date.parse(atIso)
      if (Number.isNaN(outTs) || outTs <= inTs) {
        throw new Error("Check-out time must be strictly after check-in time.")
      }

      if (
        hasOverlappingSession(
          attendanceSessions,
          openSession.attendanceId,
          openSession.checkIn,
          atIso,
          openSession.id
        )
      ) {
        throw new Error("Session check-out overlaps another session.")
      }

      const totalMinutes = Math.floor((outTs - inTs) / 60000)
      const updatedSession: AttendanceSessionRecord = {
        ...openSession,
        checkOut: atIso,
        totalMinutes,
      }

      const nextSessions = attendanceSessions.map((s) =>
        s.id === updatedSession.id ? updatedSession : s
      )
      setAttendanceSessions(nextSessions)

      const parent = attendanceRecords.find(
        (ar) => ar.id === openSession.attendanceId
      )
      if (parent) {
        syncParentAttendance(
          companyId,
          membershipId,
          parent.id,
          parent.attendanceDate,
          nextSessions
        )
      }

      return updatedSession
    },
    [
      assertActiveMember,
      attendanceRecords,
      attendanceSessions,
      syncParentAttendance,
    ]
  )

  const submitRegularization = React.useCallback(
    (input: SubmitRegularizationInput): AttendanceRegularizationRecord => {
      assertActiveMember(input.companyId, input.membershipId)
      if (
        Date.parse(input.requestedCheckOut) <=
        Date.parse(input.requestedCheckIn)
      ) {
        throw new Error(
          "Requested check-out must be strictly after check-in."
        )
      }
      if (!input.reason.trim()) {
        throw new Error("Provide a reason for attendance correction.")
      }

      const created: AttendanceRegularizationRecord = {
        id: `reg-${Date.now().toString(36)}`,
        companyId: input.companyId,
        membershipId: input.membershipId,
        attendanceDate: input.attendanceDate,
        requestedCheckIn: input.requestedCheckIn,
        requestedCheckOut: input.requestedCheckOut,
        reason: input.reason.trim(),
        status: "Pending",
        reviewedBy: null,
        reviewedByName: null,
        reviewedAt: null,
        createdAt: new Date().toISOString(),
      }
      setRegularizations((prev) => [created, ...prev])
      return created
    },
    [assertActiveMember]
  )

  const reviewRegularization = React.useCallback(
    (params: {
      companyId: string
      requestId: string
      decision: "Approved" | "Rejected"
      reviewerId: string
      reviewerName: string
      notes?: string
    }) => {
      const req = regularizations.find(
        (r) => r.id === params.requestId && r.companyId === params.companyId
      )
      if (!req) throw new Error("Regularization request not found.")
      if (req.membershipId === params.reviewerId) {
        throw new Error(
          "Employees cannot approve their own attendance correction requests."
        )
      }

      const now = new Date().toISOString()
      setRegularizations((prev) =>
        prev.map((r) =>
          r.id === req.id
            ? {
                ...r,
                status: params.decision,
                reviewedBy: params.reviewerId,
                reviewedByName: params.reviewerName,
                reviewedAt: now,
              }
            : r
        )
      )

      if (params.decision !== "Approved") return

      const existingRec = attendanceRecords.find(
        (ar) =>
          ar.companyId === params.companyId &&
          ar.membershipId === req.membershipId &&
          ar.attendanceDate === req.attendanceDate
      )
      const oldSummary = existingRec
        ? `checkIn: ${existingRec.checkIn ?? "none"}, checkOut: ${existingRec.checkOut ?? "none"}, mins: ${existingRec.totalWorkingMinutes}`
        : "No prior attendance record"

      const targetAttId = existingRec?.id ?? `att-${Date.now().toString(36)}`
      if (!existingRec) {
        const createdRec: AttendanceRecord = {
          id: targetAttId,
          companyId: params.companyId,
          membershipId: req.membershipId,
          attendanceDate: req.attendanceDate,
          checkIn: req.requestedCheckIn,
          checkOut: req.requestedCheckOut,
          totalWorkingMinutes: 0,
          overtimeMinutes: 0,
          isLateArrival: false,
          isEarlyDeparture: false,
          hasMissingCheckout: false,
          status: "Present",
          entryMethod: "Regularized",
          createdAt: now,
          updatedAt: now,
        }
        setAttendanceRecords((prev) => [createdRec, ...prev])
      }

      const mins = Math.floor(
        (Date.parse(req.requestedCheckOut) - Date.parse(req.requestedCheckIn)) /
          60000
      )
      const replacedSession: AttendanceSessionRecord = {
        id: `as-reg-${Date.now().toString(36)}`,
        companyId: params.companyId,
        attendanceId: targetAttId,
        checkIn: req.requestedCheckIn,
        checkOut: req.requestedCheckOut,
        totalMinutes: mins,
        createdAt: now,
      }

      const nextSessions = [
        ...attendanceSessions.filter((s) => s.attendanceId !== targetAttId),
        replacedSession,
      ]
      setAttendanceSessions(nextSessions)
      syncParentAttendance(
        params.companyId,
        req.membershipId,
        targetAttId,
        req.attendanceDate,
        nextSessions,
        "Regularized"
      )

      setAttendanceEdits((prev) => [
        {
          id: `ae-${Date.now().toString(36)}`,
          companyId: params.companyId,
          attendanceId: targetAttId,
          oldValues: oldSummary,
          newValues: `checkIn: ${req.requestedCheckIn}, checkOut: ${req.requestedCheckOut}, mins: ${mins}`,
          reason: params.notes?.trim() || req.reason,
          updatedBy: params.reviewerId,
          updatedByName: params.reviewerName,
          createdAt: now,
        },
        ...prev,
      ])
    },
    [
      regularizations,
      attendanceRecords,
      attendanceSessions,
      syncParentAttendance,
    ]
  )

  const applyLeave = React.useCallback(
    (input: SubmitLeaveInput): LeaveRequestRecord => {
      assertActiveMember(input.companyId, input.membershipId)
      const lt = leaveTypes.find(
        (t) => t.id === input.leaveTypeId && t.companyId === input.companyId
      )
      if (!lt) throw new Error("Leave type not found in active company.")
      if (input.endDate < input.startDate) {
        throw new Error("End date must be on or after start date.")
      }
      if (input.isHalfDay && input.startDate !== input.endDate) {
        throw new Error("Half-day leave must be applied on a single day.")
      }

      if (
        hasOverlappingLeave(
          leaveRequests,
          input.companyId,
          input.membershipId,
          input.startDate,
          input.endDate
        )
      ) {
        throw new Error(
          "Selected dates overlap an existing approved leave request."
        )
      }

      const empSched = schedules.find(
        (sc) =>
          sc.companyId === input.companyId &&
          sc.membershipId === input.membershipId
      )
      const totalDays = calculateLeaveWorkingDays({
        startDate: input.startDate,
        endDate: input.endDate,
        isHalfDay: input.isHalfDay,
        holidays,
        workingDays,
        weeklyOffDays: empSched?.weeklyOffDays,
        companyId: input.companyId,
      })

      if (totalDays <= 0) {
        throw new Error(
          "Selected range contains only company holidays or weekly-off days."
        )
      }

      const year = Number.parseInt(input.startDate.slice(0, 4), 10)
      if (lt.isPaid) {
        const bal = leaveBalances.find(
          (b) =>
            b.companyId === input.companyId &&
            b.membershipId === input.membershipId &&
            b.leaveTypeId === lt.id &&
            b.year === year
        )
        if (!bal || bal.remainingDays < totalDays) {
          throw new Error(
            `Insufficient ${lt.name} balance (available ${bal?.remainingDays ?? 0} days, requested ${totalDays} days).`
          )
        }
      }

      const now = new Date().toISOString()
      const created: LeaveRequestRecord = {
        id: `lr-${Date.now().toString(36)}`,
        companyId: input.companyId,
        membershipId: input.membershipId,
        leaveTypeId: input.leaveTypeId,
        startDate: input.startDate,
        endDate: input.endDate,
        isHalfDay: input.isHalfDay,
        halfDayPeriod: input.isHalfDay ? input.halfDayPeriod : null,
        totalDays,
        reason: input.reason.trim(),
        status: "Pending",
        approvedBy: null,
        approvedByName: null,
        approvalNotes: "",
        createdAt: now,
        updatedAt: now,
      }
      setLeaveRequests((prev) => [created, ...prev])
      return created
    },
    [
      assertActiveMember,
      leaveTypes,
      leaveRequests,
      schedules,
      holidays,
      workingDays,
      leaveBalances,
    ]
  )

  const reviewLeave = React.useCallback(
    (params: {
      companyId: string
      requestId: string
      decision: "Approved" | "Rejected"
      approverId: string
      approverName: string
      notes?: string
    }) => {
      const req = leaveRequests.find(
        (r) => r.id === params.requestId && r.companyId === params.companyId
      )
      if (!req) throw new Error("Leave request not found.")
      if (req.status !== "Pending") {
        throw new Error("Only Pending leave requests may be reviewed.")
      }
      if (req.membershipId === params.approverId) {
        throw new Error(
          "Separation of duties: employees cannot approve their own leave requests."
        )
      }

      const now = new Date().toISOString()
      if (params.decision === "Rejected") {
        setLeaveRequests((prev) =>
          prev.map((r) =>
            r.id === req.id
              ? {
                  ...r,
                  status: "Rejected",
                  approvedBy: params.approverId,
                  approvedByName: params.approverName,
                  approvalNotes: params.notes?.trim() ?? "",
                  updatedAt: now,
                }
              : r
          )
        )
        return
      }

      if (
        hasOverlappingLeave(
          leaveRequests,
          params.companyId,
          req.membershipId,
          req.startDate,
          req.endDate,
          req.id
        )
      ) {
        throw new Error("Leave dates overlap an already approved leave request.")
      }

      const lt = leaveTypes.find((t) => t.id === req.leaveTypeId)
      const year = Number.parseInt(req.startDate.slice(0, 4), 10)
      if (lt?.isPaid) {
        const bal = leaveBalances.find(
          (b) =>
            b.companyId === params.companyId &&
            b.membershipId === req.membershipId &&
            b.leaveTypeId === req.leaveTypeId &&
            b.year === year
        )
        if (!bal || bal.remainingDays < req.totalDays) {
          throw new Error("Insufficient leave balance to approve request.")
        }

        setLeaveBalances((prev) =>
          prev.map((b) =>
            b.id === bal.id
              ? {
                  ...b,
                  usedDays: b.usedDays + req.totalDays,
                  remainingDays: b.remainingDays - req.totalDays,
                  updatedAt: now,
                }
              : b
          )
        )
      }

      setLeaveBalanceTxs((prev) => [
        {
          id: `lbt-${Date.now().toString(36)}`,
          companyId: params.companyId,
          membershipId: req.membershipId,
          leaveTypeId: req.leaveTypeId,
          leaveRequestId: req.id,
          year,
          transactionType: "Usage",
          days: -req.totalDays,
          reason: `Approved ${req.isHalfDay ? "half-day " : ""}leave: ${req.reason}`,
          createdByName: params.approverName,
          createdAt: now,
        },
        ...prev,
      ])

      setLeaveRequests((prev) =>
        prev.map((r) =>
          r.id === req.id
            ? {
                ...r,
                status: "Approved",
                approvedBy: params.approverId,
                approvedByName: params.approverName,
                approvalNotes: params.notes?.trim() ?? "",
                updatedAt: now,
              }
            : r
        )
      )
    },
    [leaveRequests, leaveTypes, leaveBalances]
  )

  const toggleWorkingDay = React.useCallback(
    (companyId: string, dayOfWeek: number) => {
      setWorkingDays((prev) =>
        prev.map((w) =>
          w.companyId === companyId && w.dayOfWeek === dayOfWeek
            ? {
                ...w,
                isWorkingDay: !w.isWorkingDay,
                expectedMinutes: !w.isWorkingDay ? 480 : 0,
              }
            : w
        )
      )
    },
    []
  )

  const addHoliday = React.useCallback(
    (
      companyId: string,
      holidayDate: string,
      name: string,
      isOptional = false
    ): CompanyHolidayRecord => {
      if (
        holidays.some(
          (h) => h.companyId === companyId && h.holidayDate === holidayDate
        )
      ) {
        throw new Error(`Holiday already configured on ${holidayDate}.`)
      }
      const created: CompanyHolidayRecord = {
        id: `hol-${Date.now().toString(36)}`,
        companyId,
        holidayDate,
        name: name.trim(),
        isOptional,
        createdAt: new Date().toISOString(),
      }
      setHolidays((prev) => [...prev, created])
      return created
    },
    [holidays]
  )

  const updateLeavePolicyLimits = React.useCallback(
    (
      companyId: string,
      policyId: string,
      annualLimit: number,
      monthlyLimit: number
    ) => {
      setLeavePolicies((prev) =>
        prev.map((p) =>
          p.companyId === companyId && p.id === policyId
            ? {
                ...p,
                annualLeaveLimit: Math.max(0, annualLimit),
                monthlyLeaveLimit: Math.max(0, monthlyLimit),
              }
            : p
        )
      )
    },
    []
  )

  const value = React.useMemo<HrContextValue>(
    () => ({
      workingDays,
      holidays,
      schedules,
      attendanceRecords,
      attendanceSessions,
      attendanceEdits,
      regularizations,
      leavePolicies,
      leaveTypes,
      policyAssignments,
      leaveBalances,
      leaveBalanceTxs,
      leaveRequests,
      clockIn,
      clockOut,
      submitRegularization,
      reviewRegularization,
      applyLeave,
      reviewLeave,
      toggleWorkingDay,
      addHoliday,
      updateLeavePolicyLimits,
    }),
    [
      workingDays,
      holidays,
      schedules,
      attendanceRecords,
      attendanceSessions,
      attendanceEdits,
      regularizations,
      leavePolicies,
      leaveTypes,
      policyAssignments,
      leaveBalances,
      leaveBalanceTxs,
      leaveRequests,
      clockIn,
      clockOut,
      submitRegularization,
      reviewRegularization,
      applyLeave,
      reviewLeave,
      toggleWorkingDay,
      addHoliday,
      updateLeavePolicyLimits,
    ]
  )

  return <HrContext.Provider value={value}>{children}</HrContext.Provider>
}
