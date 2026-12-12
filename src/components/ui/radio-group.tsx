import * as React from "react"
import { cn } from "@/lib/utils"

interface RadioGroupContextValue {
  name: string
  value?: string
  onValueChange?: (value: string) => void
  disabled?: boolean
}

const RadioGroupContext = React.createContext<RadioGroupContextValue | null>(null)

export interface RadioGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  name?: string
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  disabled?: boolean
  orientation?: "horizontal" | "vertical"
}

const RadioGroup = React.forwardRef<HTMLDivElement, RadioGroupProps>(
  (
    {
      className,
      name,
      value,
      defaultValue,
      onValueChange,
      disabled,
      orientation = "vertical",
      children,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId()
    const [internalValue, setInternalValue] = React.useState(defaultValue)
    const isControlled = value !== undefined
    const currentValue = isControlled ? value : internalValue

    const handleValueChange = React.useCallback(
      (nextValue: string) => {
        if (!isControlled) {
          setInternalValue(nextValue)
        }
        onValueChange?.(nextValue)
      },
      [isControlled, onValueChange]
    )

    return (
      <RadioGroupContext.Provider
        value={{
          name: name ?? `radio-group-${generatedId}`,
          value: currentValue,
          onValueChange: handleValueChange,
          disabled,
        }}
      >
        <div
          ref={ref}
          role="radiogroup"
          className={cn(
            "flex gap-3",
            orientation === "vertical" ? "flex-col" : "flex-row flex-wrap",
            className
          )}
          {...props}
        >
          {children}
        </div>
      </RadioGroupContext.Provider>
    )
  }
)
RadioGroup.displayName = "RadioGroup"

export interface RadioGroupItemProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  value: string
  label?: string
  description?: string
}

const RadioGroupItem = React.forwardRef<HTMLInputElement, RadioGroupItemProps>(
  ({ className, value, label, description, disabled, id, ...props }, ref) => {
    const context = React.useContext(RadioGroupContext)
    const generatedId = React.useId()
    const inputId = id ?? generatedId
    const isChecked = context?.value === value
    const isDisabled = disabled ?? context?.disabled

    return (
      <label
        htmlFor={inputId}
        className={cn(
          "inline-flex items-start gap-2.5 text-sm select-none",
          isDisabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
          className
        )}
      >
        <span
          className={cn(
            "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-input bg-background transition-colors",
            isChecked && "border-primary"
          )}
        >
          <input
            ref={ref}
            id={inputId}
            type="radio"
            name={context?.name}
            value={value}
            checked={isChecked}
            disabled={isDisabled}
            onChange={() => context?.onValueChange?.(value)}
            className="sr-only"
            {...props}
          />
          {isChecked && (
            <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
          )}
        </span>
        {(label || description) && (
          <span className="flex flex-col">
            {label && (
              <span className="text-xs font-medium leading-tight text-foreground">
                {label}
              </span>
            )}
            {description && (
              <span className="text-[11px] text-muted-foreground mt-0.5">
                {description}
              </span>
            )}
          </span>
        )}
      </label>
    )
  }
)
RadioGroupItem.displayName = "RadioGroupItem"

export { RadioGroup, RadioGroupItem }
