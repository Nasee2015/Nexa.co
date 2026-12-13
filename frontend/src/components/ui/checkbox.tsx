import * as React from "react"
import { Check, Minus } from "lucide-react"
import { cn } from "@/lib/utils"

export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  indeterminate?: boolean
  onCheckedChange?: (checked: boolean) => void
  error?: boolean
}

const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  (
    {
      className,
      checked,
      defaultChecked,
      indeterminate = false,
      disabled,
      onChange,
      onCheckedChange,
      error,
      ...props
    },
    ref
  ) => {
    const innerRef = React.useRef<HTMLInputElement>(null)

    React.useImperativeHandle(ref, () => innerRef.current as HTMLInputElement)

    React.useEffect(() => {
      if (innerRef.current) {
        innerRef.current.indeterminate = indeterminate
      }
    }, [indeterminate])

    const [internalChecked, setInternalChecked] = React.useState(
      Boolean(defaultChecked)
    )
    const isControlled = checked !== undefined
    const isChecked = isControlled ? Boolean(checked) : internalChecked

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!isControlled) {
        setInternalChecked(e.target.checked)
      }
      onChange?.(e)
      onCheckedChange?.(e.target.checked)
    }

    return (
      <label
        className={cn(
          "relative inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border border-input bg-background shadow-2xs transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1",
          (isChecked || indeterminate) &&
            "border-primary bg-primary text-primary-foreground",
          error && "border-destructive",
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
          className
        )}
      >
        <input
          ref={innerRef}
          type="checkbox"
          checked={isControlled ? checked : undefined}
          defaultChecked={!isControlled ? defaultChecked : undefined}
          disabled={disabled}
          onChange={handleChange}
          className="sr-only"
          {...props}
        />
        {indeterminate ? (
          <Minus className="h-3 w-3 stroke-[3]" aria-hidden="true" />
        ) : isChecked ? (
          <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
        ) : null}
      </label>
    )
  }
)
Checkbox.displayName = "Checkbox"

export { Checkbox }
