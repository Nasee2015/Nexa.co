import * as React from "react"
import { FormDialog } from "@/components/dialogs"
import { DatePickerInput, TextareaInput, TextInput } from "@/components/forms"
import { useHr } from "@/hooks/use-hr"
import { useToast } from "@/hooks/use-toast"

export interface RegularizationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyId: string
  membershipId: string
  employeeName: string
  presetDate?: string
}

export const RegularizationDialog: React.FC<RegularizationDialogProps> = (
  props
) => {
  const formKey = `${props.companyId}-${props.membershipId}-${props.presetDate ?? ""}-${props.open ? "1" : "0"}`
  return <RegularizationDialogInner key={formKey} {...props} />
}

const RegularizationDialogInner: React.FC<RegularizationDialogProps> = ({
  open,
  onOpenChange,
  companyId,
  membershipId,
  employeeName,
  presetDate,
}) => {
  const { submitRegularization } = useHr()
  const { success, error: toastError } = useToast()

  const [attDate, setAttDate] = React.useState(
    () => presetDate ?? new Date().toISOString().slice(0, 10)
  )
  const [checkInTime, setCheckInTime] = React.useState("09:00")
  const [checkOutTime, setCheckOutTime] = React.useState("18:00")
  const [reason, setReason] = React.useState("")
  const [errMsg, setErrMsg] = React.useState<string | undefined>()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!reason.trim()) {
      setErrMsg("Provide a clear reason for the attendance correction.")
      return
    }

    try {
      submitRegularization({
        companyId,
        membershipId,
        attendanceDate: attDate,
        requestedCheckIn: `${attDate}T${checkInTime}:00.000Z`,
        requestedCheckOut: `${attDate}T${checkOutTime}:00.000Z`,
        reason,
      })
      onOpenChange(false)
      success(
        "Correction Request Submitted",
        `Sent to manager for approval (${employeeName}).`
      )
    } catch (err) {
      toastError(
        "Request Failed",
        err instanceof Error ? err.message : "Unable to submit request."
      )
    }
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Request Attendance Correction"
      description="Approved corrections create an immutable audit entry in attendance_edits without silently erasing history."
      submitLabel="Submit Correction Request"
      onSubmit={handleSubmit}
    >
      <DatePickerInput
        label="Attendance Date"
        required
        value={attDate}
        onChange={(e) => setAttDate(e.target.value)}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextInput
          label="Requested Check-In (UTC HH:mm)"
          type="time"
          required
          value={checkInTime}
          onChange={(e) => setCheckInTime(e.target.value)}
        />
        <TextInput
          label="Requested Check-Out (UTC HH:mm)"
          type="time"
          required
          value={checkOutTime}
          onChange={(e) => setCheckOutTime(e.target.value)}
        />
      </div>

      <TextareaInput
        label="Reason for Missing Punch / Correction"
        required
        placeholder="e.g., Forgot to check out after client field visit..."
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
