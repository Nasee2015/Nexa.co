export type AttendanceStatus =
  | "Present"
  | "Absent"
  | "Half Day"
  | "Leave"
  | "Holiday"
  | "Weekly Off"

export type AttendanceEntryMethod =
  | "Web Clock"
  | "Mobile"
  | "Biometric"
  | "Regularized"
  | "System"

export type RegularizationStatus = "Pending" | "Approved" | "Rejected"

export type LeaveRequestStatus =
  | "Pending"
  | "Approved"
  | "Rejected"
  | "Cancelled"

export type HalfDayPeriod = "First Half" | "Second Half"

export type LeaveBalanceTxType =
  | "Allocation"
  | "Usage"
  | "Adjustment"
  | "Reversal"

export interface CompanyWorkingDayRecord {
  id: string
  companyId: string
  dayOfWeek: number // 0=Sunday .. 6=Saturday
  isWorkingDay: boolean
  isHalfDay: boolean
  defaultStartTime: string // HH:mm
  defaultEndTime: string // HH:mm
  expectedMinutes: number
  graceMinutes: number
  overtimeEnabled: boolean
  overtimeThresholdMinutes: number
}

export interface CompanyHolidayRecord {
  id: string
  companyId: string
  holidayDate: string // YYYY-MM-DD
  name: string
  isOptional: boolean
  createdAt: string
}

export interface EmployeeWorkScheduleRecord {
  id: string
  companyId: string
  membershipId: string
  shiftName: string
  startTime: string
  endTime: string
  weeklyOffDays: number[]
  expectedDailyMinutes: number
  overtimeEligible: boolean
  effectiveFrom: string
  effectiveTo: string | null
}

export interface AttendanceRecord {
  id: string
  companyId: string
  membershipId: string
  attendanceDate: string // YYYY-MM-DD
  checkIn: string | null
  checkOut: string | null
  totalWorkingMinutes: number
  overtimeMinutes: number
  isLateArrival: boolean
  isEarlyDeparture: boolean
  hasMissingCheckout: boolean
  status: AttendanceStatus
  entryMethod: AttendanceEntryMethod
  createdAt: string
  updatedAt: string
}

export interface AttendanceSessionRecord {
  id: string
  companyId: string
  attendanceId: string
  checkIn: string
  checkOut: string | null
  totalMinutes: number
  createdAt: string
}

export interface AttendanceEditRecord {
  id: string
  companyId: string
  attendanceId: string
  oldValues: string
  newValues: string
  reason: string
  updatedBy: string
  updatedByName: string
  createdAt: string
}

export interface AttendanceRegularizationRecord {
  id: string
  companyId: string
  membershipId: string
  attendanceDate: string
  requestedCheckIn: string
  requestedCheckOut: string
  reason: string
  status: RegularizationStatus
  reviewedBy: string | null
  reviewedByName: string | null
  reviewedAt: string | null
  createdAt: string
}

export interface LeavePolicyRecord {
  id: string
  companyId: string
  name: string
  annualLeaveLimit: number
  monthlyLeaveLimit: number
  isActive: boolean
  createdAt: string
}

export interface LeaveTypeRecord {
  id: string
  companyId: string
  name: string
  isPaid: boolean
  annualLimit: number
  isActive: boolean
  createdAt: string
}

export interface LeavePolicyAssignmentRecord {
  id: string
  companyId: string
  membershipId: string
  policyId: string
  effectiveFrom: string
  effectiveTo: string | null
}

export interface LeaveRequestRecord {
  id: string
  companyId: string
  membershipId: string
  leaveTypeId: string
  startDate: string
  endDate: string
  isHalfDay: boolean
  halfDayPeriod: HalfDayPeriod | null
  totalDays: number
  reason: string
  status: LeaveRequestStatus
  approvedBy: string | null
  approvedByName: string | null
  approvalNotes: string
  createdAt: string
  updatedAt: string
}

export interface LeaveBalanceRecord {
  id: string
  companyId: string
  membershipId: string
  leaveTypeId: string
  year: number
  allocatedDays: number
  usedDays: number
  remainingDays: number
  updatedAt: string
}

export interface LeaveBalanceTransactionRecord {
  id: string
  companyId: string
  membershipId: string
  leaveTypeId: string
  leaveRequestId: string | null
  year: number
  transactionType: LeaveBalanceTxType
  days: number
  reason: string
  createdByName: string
  createdAt: string
}
