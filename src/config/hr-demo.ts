import type {
  AttendanceEditRecord,
  AttendanceRecord,
  AttendanceRegularizationRecord,
  AttendanceSessionRecord,
  CompanyHolidayRecord,
  CompanyWorkingDayRecord,
  EmployeeWorkScheduleRecord,
  LeaveBalanceRecord,
  LeaveBalanceTransactionRecord,
  LeavePolicyAssignmentRecord,
  LeavePolicyRecord,
  LeaveRequestRecord,
  LeaveTypeRecord,
} from "@/types/hr"

export const initialWorkingDays: CompanyWorkingDayRecord[] = []
export const initialHolidays: CompanyHolidayRecord[] = []
export const initialEmployeeSchedules: EmployeeWorkScheduleRecord[] = []
export const initialAttendanceRecords: AttendanceRecord[] = []
export const initialAttendanceSessions: AttendanceSessionRecord[] = []
export const initialAttendanceEdits: AttendanceEditRecord[] = []
export const initialRegularizationRequests: AttendanceRegularizationRecord[] = []
export const initialLeavePolicies: LeavePolicyRecord[] = []
export const initialLeaveTypes: LeaveTypeRecord[] = []
export const initialLeavePolicyAssignments: LeavePolicyAssignmentRecord[] = []
export const initialLeaveBalances: LeaveBalanceRecord[] = []
export const initialLeaveBalanceTransactions: LeaveBalanceTransactionRecord[] = []
export const initialLeaveRequests: LeaveRequestRecord[] = []
