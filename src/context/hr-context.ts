import * as React from "react"
import type {
  AttendanceEditRecord,
  AttendanceEntryMethod,
  AttendanceRecord,
  AttendanceRegularizationRecord,
  AttendanceSessionRecord,
  CompanyHolidayRecord,
  CompanyWorkingDayRecord,
  EmployeeWorkScheduleRecord,
  HalfDayPeriod,
  LeaveBalanceRecord,
  LeaveBalanceTransactionRecord,
  LeavePolicyAssignmentRecord,
  LeavePolicyRecord,
  LeaveRequestRecord,
  LeaveTypeRecord,
} from "@/types/hr"

export interface SubmitLeaveInput {
  companyId: string
  membershipId: string
  leaveTypeId: string
  startDate: string
  endDate: string
  isHalfDay: boolean
  halfDayPeriod: HalfDayPeriod | null
  reason: string
}

export interface SubmitRegularizationInput {
  companyId: string
  membershipId: string
  attendanceDate: string
  requestedCheckIn: string
  requestedCheckOut: string
  reason: string
}

export interface HrContextValue {
  workingDays: CompanyWorkingDayRecord[]
  holidays: CompanyHolidayRecord[]
  schedules: EmployeeWorkScheduleRecord[]
  attendanceRecords: AttendanceRecord[]
  attendanceSessions: AttendanceSessionRecord[]
  attendanceEdits: AttendanceEditRecord[]
  regularizations: AttendanceRegularizationRecord[]
  leavePolicies: LeavePolicyRecord[]
  leaveTypes: LeaveTypeRecord[]
  policyAssignments: LeavePolicyAssignmentRecord[]
  leaveBalances: LeaveBalanceRecord[]
  leaveBalanceTxs: LeaveBalanceTransactionRecord[]
  leaveRequests: LeaveRequestRecord[]
  clockIn: (
    companyId: string,
    membershipId: string,
    atIso?: string,
    entryMethod?: AttendanceEntryMethod
  ) => AttendanceSessionRecord
  clockOut: (
    companyId: string,
    membershipId: string,
    atIso?: string
  ) => AttendanceSessionRecord
  submitRegularization: (
    input: SubmitRegularizationInput
  ) => AttendanceRegularizationRecord
  reviewRegularization: (params: {
    companyId: string
    requestId: string
    decision: "Approved" | "Rejected"
    reviewerId: string
    reviewerName: string
    notes?: string
  }) => void
  applyLeave: (input: SubmitLeaveInput) => LeaveRequestRecord
  reviewLeave: (params: {
    companyId: string
    requestId: string
    decision: "Approved" | "Rejected"
    approverId: string
    approverName: string
    notes?: string
  }) => void
  toggleWorkingDay: (companyId: string, dayOfWeek: number) => void
  addHoliday: (
    companyId: string,
    holidayDate: string,
    name: string,
    isOptional?: boolean
  ) => CompanyHolidayRecord
  updateLeavePolicyLimits: (
    companyId: string,
    policyId: string,
    annualLimit: number,
    monthlyLimit: number
  ) => void
}

export const HrContext = React.createContext<HrContextValue | undefined>(
  undefined
)
