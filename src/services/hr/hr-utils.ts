import type {
  AttendanceRecord,
  AttendanceSessionRecord,
  CompanyHolidayRecord,
  CompanyWorkingDayRecord,
  LeaveRequestRecord,
} from "@/types/hr"

export function calculateSessionMinutes(
  checkInIso: string,
  checkOutIso: string | null
): number {
  if (!checkOutIso) return 0
  const start = Date.parse(checkInIso)
  const end = Date.parse(checkOutIso)
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0
  return Math.floor((end - start) / 60000)
}

/**
 * Mirrors PostgreSQL `validate_attendance_session_bounds()`.
 * Prevents overlapping sessions or multiple simultaneous open sessions.
 */
export function hasOverlappingSession(
  sessions: AttendanceSessionRecord[],
  attendanceId: string,
  checkInIso: string,
  checkOutIso: string | null,
  excludeSessionId?: string
): boolean {
  const newStart = Date.parse(checkInIso)
  const newEnd = checkOutIso ? Date.parse(checkOutIso) : Number.POSITIVE_INFINITY
  if (Number.isNaN(newStart) || Number.isNaN(newEnd) || newEnd <= newStart) {
    return true
  }

  for (const s of sessions) {
    if (s.attendanceId !== attendanceId) continue
    if (excludeSessionId && s.id === excludeSessionId) continue
    const sStart = Date.parse(s.checkIn)
    const sEnd = s.checkOut ? Date.parse(s.checkOut) : Number.POSITIVE_INFINITY
    if (sStart < newEnd && newStart < sEnd) {
      return true
    }
  }
  return false
}

export function recalculateAttendanceFromSessions(params: {
  sessions: AttendanceSessionRecord[]
  expectedStartTime?: string // HH:mm
  expectedEndTime?: string // HH:mm
  expectedMinutes?: number
  graceMinutes?: number
  overtimeEnabled?: boolean
  overtimeThresholdMinutes?: number
}): {
  firstCheckIn: string | null
  lastCheckOut: string | null
  totalWorkingMinutes: number
  hasMissingCheckout: boolean
  isLateArrival: boolean
  isEarlyDeparture: boolean
  overtimeMinutes: number
} {
  const sorted = [...params.sessions].sort(
    (a, b) => Date.parse(a.checkIn) - Date.parse(b.checkIn)
  )
  if (sorted.length === 0) {
    return {
      firstCheckIn: null,
      lastCheckOut: null,
      totalWorkingMinutes: 0,
      hasMissingCheckout: false,
      isLateArrival: false,
      isEarlyDeparture: false,
      overtimeMinutes: 0,
    }
  }

  const firstCheckIn = sorted[0].checkIn
  const openSessions = sorted.filter((s) => !s.checkOut)
  const hasMissingCheckout = openSessions.length > 0

  let totalWorkingMinutes = 0
  let maxOutTs = 0
  let lastCheckOut: string | null = null

  for (const s of sorted) {
    if (s.checkOut) {
      totalWorkingMinutes += calculateSessionMinutes(s.checkIn, s.checkOut)
      const outTs = Date.parse(s.checkOut)
      if (outTs > maxOutTs) {
        maxOutTs = outTs
        lastCheckOut = s.checkOut
      }
    }
  }

  const expStart = params.expectedStartTime ?? "09:00"
  const [startH, startM] = expStart.split(":").map((v) => Number.parseInt(v, 10))
  const grace = params.graceMinutes ?? 15
  const inDate = new Date(firstCheckIn)
  const inMinutesUtc = inDate.getUTCHours() * 60 + inDate.getUTCMinutes()
  const isLateArrival = inMinutesUtc > startH * 60 + startM + grace

  const expEnd = params.expectedEndTime ?? "18:00"
  const [endH, endM] = expEnd.split(":").map((v) => Number.parseInt(v, 10))
  const expMins = params.expectedMinutes ?? 480
  let isEarlyDeparture = false
  if (!hasMissingCheckout && lastCheckOut) {
    const outDate = new Date(lastCheckOut)
    const outMinutesUtc = outDate.getUTCHours() * 60 + outDate.getUTCMinutes()
    isEarlyDeparture =
      outMinutesUtc < endH * 60 + endM && totalWorkingMinutes < expMins
  }

  const otThresh = params.overtimeThresholdMinutes ?? expMins
  const overtimeMinutes =
    params.overtimeEnabled && totalWorkingMinutes > otThresh
      ? totalWorkingMinutes - otThresh
      : 0

  return {
    firstCheckIn,
    lastCheckOut: hasMissingCheckout ? null : lastCheckOut,
    totalWorkingMinutes,
    hasMissingCheckout,
    isLateArrival,
    isEarlyDeparture,
    overtimeMinutes,
  }
}

/**
 * Calculates chargeable leave days excluding company holidays and weekly-off days.
 * Mirrors PostgreSQL `calculate_leave_working_days()`.
 */
export function calculateLeaveWorkingDays(params: {
  startDate: string
  endDate: string
  isHalfDay: boolean
  holidays: CompanyHolidayRecord[]
  workingDays: CompanyWorkingDayRecord[]
  weeklyOffDays?: number[]
  companyId: string
}): number {
  const { startDate, endDate, isHalfDay, holidays, workingDays, weeklyOffDays, companyId } =
    params
  if (!startDate || !endDate || endDate < startDate) return 0

  const holidaySet = new Set(
    holidays
      .filter((h) => h.companyId === companyId && !h.isOptional)
      .map((h) => h.holidayDate)
  )

  let count = 0
  let cursor = new Date(`${startDate}T00:00:00Z`)
  const end = new Date(`${endDate}T00:00:00Z`)

  while (cursor <= end) {
    const iso = cursor.toISOString().slice(0, 10)
    const dow = cursor.getUTCDay()

    if (!holidaySet.has(iso)) {
      let isWorking = dow >= 1 && dow <= 5
      if (weeklyOffDays) {
        isWorking = !weeklyOffDays.includes(dow)
      } else {
        const dayCfg = workingDays.find(
          (w) => w.companyId === companyId && w.dayOfWeek === dow
        )
        if (dayCfg) isWorking = dayCfg.isWorkingDay
      }
      if (isWorking) count += 1
    }

    cursor = new Date(cursor.getTime() + 86400000)
  }

  if (isHalfDay) {
    if (startDate !== endDate || count < 1) return 0
    return 0.5
  }

  return count
}

export function hasOverlappingLeave(
  requests: LeaveRequestRecord[],
  companyId: string,
  membershipId: string,
  startDate: string,
  endDate: string,
  excludeRequestId?: string
): boolean {
  return requests.some(
    (r) =>
      r.companyId === companyId &&
      r.membershipId === membershipId &&
      r.status === "Approved" &&
      r.id !== excludeRequestId &&
      r.startDate <= endDate &&
      startDate <= r.endDate
  )
}

export interface WorkingHoursAggregate {
  dailyMinutes: number
  weeklyMinutes: number
  monthlyMinutes: number
  overtimeMinutes: number
  lateCount: number
  earlyDepartureCount: number
  missingCheckoutCount: number
}

export function aggregateWorkingHours(
  records: AttendanceRecord[],
  companyId: string,
  membershipId: string,
  referenceDate: string
): WorkingHoursAggregate {
  const ref = new Date(`${referenceDate}T00:00:00Z`)
  const day = ref.getUTCDay()
  const mondayOffset = day === 0 ? 6 : day - 1
  const weekStart = new Date(ref.getTime() - mondayOffset * 86400000)
    .toISOString()
    .slice(0, 10)
  const monthPrefix = referenceDate.slice(0, 7)

  let dailyMinutes = 0
  let weeklyMinutes = 0
  let monthlyMinutes = 0
  let overtimeMinutes = 0
  let lateCount = 0
  let earlyDepartureCount = 0
  let missingCheckoutCount = 0

  for (const r of records) {
    if (r.companyId !== companyId || r.membershipId !== membershipId) continue

    if (r.attendanceDate === referenceDate) {
      dailyMinutes += r.totalWorkingMinutes
    }
    if (r.attendanceDate >= weekStart && r.attendanceDate <= referenceDate) {
      weeklyMinutes += r.totalWorkingMinutes
    }
    if (r.attendanceDate.startsWith(monthPrefix)) {
      monthlyMinutes += r.totalWorkingMinutes
      overtimeMinutes += r.overtimeMinutes
      if (r.isLateArrival) lateCount += 1
      if (r.isEarlyDeparture) earlyDepartureCount += 1
      if (r.hasMissingCheckout) missingCheckoutCount += 1
    }
  }

  return {
    dailyMinutes,
    weeklyMinutes,
    monthlyMinutes,
    overtimeMinutes,
    lateCount,
    earlyDepartureCount,
    missingCheckoutCount,
  }
}

export function formatMinutesAsHours(totalMinutes: number): string {
  const hrs = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  return `${hrs}h ${mins.toString().padStart(2, "0")}m`
}
