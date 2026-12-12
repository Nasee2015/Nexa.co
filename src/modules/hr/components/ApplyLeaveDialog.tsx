import * as React from "react"
import { Calendar } from "lucide-react"
import { FormDialog } from "@/components/dialogs"
import {
  CheckboxInput,
  DatePickerInput,
  SelectInput,
  TextareaInput,
} from "@/components/forms"
import { useHr } from "@/hooks/use-hr"
import { useToast } from "@/hooks/use-toast"
import { calculateLeaveWorkingDays } from "@/services/hr"
import type { HalfDayPeriod } from "@/types/hr"

export interface ApplyLeaveDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyId: string
  membershipId: string
  employeeName: string
}

export const ApplyLeaveDialog: React.FC<ApplyLeaveDialogProps> = (props) => {
  const formKey = `${props.companyId}-${props.membershipId}-${props.open ? "1" : "0"}`
  return <ApplyLeaveDialogInner key={formKey} {...props} />
}

const ApplyLeaveDialogInner: React.FC<ApplyLeaveDialogProps> = ({
  open,
  onOpenChange,
  companyId,
  membershipId,
  employeeName,
}) => {
  const {
    leaveTypes,
    leaveBalances,
    holidays,
    workingDays,
    schedules,
    applyLeave,
  } = useHr()
  const { success, error: toastError } = useToast()

  const companyLeaveTypes = React.useMemo(
    () => leaveTypes.filter((lt) => lt.companyId === companyId && lt.isActive),
    [leaveTypes, companyId]
  )

  const [leaveTypeId, setLeaveTypeId] = React.useState(
    companyLeaveTypes[0]?.id ?? ""
  )
  const [startDate, setStartDate] = React.useState(() =>
    new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  )
  const [endDate, setEndDate] = React.useState(() =>
    new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  )
  const [isHalfDay, setIsHalfDay] = React.useState(false)
  const [halfDayPeriod, setHalfDayPeriod] =
    React.useState<HalfDayPeriod>("First Half")
  const [reason, setReason] = React.useState("")
  const [errMsg, setErrMsg] = React.useState<string | undefined>()

  const empSched = schedules.find(
    (s) => s.companyId === companyId && s.membershipId === membershipId
  )
  const calculatedDays = React.useMemo(
    () =>
      calculateLeaveWorkingDays({
        startDate,
        endDate: isHalfDay ? startDate : endDate,
        isHalfDay,
        holidays,
        workingDays,
        weeklyOffDays: empSched?.weeklyOffDays,
        companyId,
      }),
    [
      startDate,
      endDate,
      isHalfDay,
      holidays,
      workingDays,
      empSched?.weeklyOffDays,
      companyId,
    ]
  )

  const selectedBalance = leaveBalances.find(
    (b) =>
      b.companyId === companyId &&
      b.membershipId === membershipId &&
      b.leaveTypeId === leaveTypeId
  )

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!reason.trim()) {
      setErrMsg("Leave reason is required.")
      return
    }

    try {
      const req = applyLeave({
        companyId,
        membershipId,
        leaveTypeId,
        startDate,
        endDate: isHalfDay ? startDate : endDate,
        isHalfDay,
        halfDayPeriod: isHalfDay ? halfDayPeriod : null,
        reason,
      })
      onOpenChange(false)
      success(
        "Leave Request Submitted",
        `${req.totalDays} working day${req.totalDays === 1 ? "" : "s"} requested (${employeeName}).`
      )
    } catch (err) {
      toastError(
        "Leave Application Blocked",
        err instanceof Error ? err.message : "Unable to apply leave."
      )
    }
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Apply Leave — ${employeeName}`}
      description="Excludes company holidays and weekly-off days automatically. Overlapping approved dates are blocked."
      submitLabel="Submit Leave Request"
      onSubmit={handleSubmit}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectInput
          label="Leave Type"
          required
          value={leaveTypeId}
          onChange={(e) => setLeaveTypeId(e.target.value)}
          options={companyLeaveTypes.map((lt) => ({
            label: `${lt.name} (${lt.isPaid ? "Paid" : "Unpaid"})`,
            value: lt.id,
          }))}
          containerClassName="sm:col-span-2"
        />

        <DatePickerInput
          label="Start Date"
          required
          value={startDate}
          onChange={(e) => {
            setStartDate(e.target.value)
            if (isHalfDay || e.target.value > endDate) {
              setEndDate(e.target.value)
            }
          }}
        />

        {!isHalfDay ? (
          <DatePickerInput
            label="End Date"
            required
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        ) : (
          <SelectInput
            label="Half Day Session"
            value={halfDayPeriod}
            onChange={(e) => setHalfDayPeriod(e.target.value as HalfDayPeriod)}
            options={[
              { label: "First Half (Morning)", value: "First Half" },
              { label: "Second Half (Afternoon)", value: "Second Half" },
            ]}
          />
        )}
      </div>

      <CheckboxInput
        label="Half-day leave (0.5 working day)"
        checked={isHalfDay}
        onChange={(e) => {
          setIsHalfDay(e.target.checked)
          if (e.target.checked) setEndDate(startDate)
        }}
      />

      <div className="rounded-md border border-border bg-muted/30 p-3 text-xs flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-primary" />
          <span>
            Chargeable working days: <strong>{calculatedDays}</strong>
          </span>
        </div>
        {selectedBalance && (
          <span className="text-muted-foreground">
            Available: <strong>{selectedBalance.remainingDays} days</strong>
          </span>
        )}
      </div>

      <TextareaInput
        label="Reason"
        required
        placeholder="Explain reason for leave..."
        value={reason}
        onChange={(e) => {
          setReason(e.target.value)
          if (errMsg) setErrMsg(undefined)
        }}
        error={errMsg}
      />
    </FormDialog>
  )
}
