import * as React from "react"
import { Calendar, Mail, Phone, Hash, X } from "lucide-react"
import { Input, type InputProps } from "@/components/ui/input"
import { Textarea, type TextareaProps } from "@/components/ui/textarea"
import { Select, type SelectOption, type SelectProps } from "@/components/ui/select"
import { Checkbox, type CheckboxProps } from "@/components/ui/checkbox"
import {
  RadioGroup,
  RadioGroupItem,
  type RadioGroupProps,
} from "@/components/ui/radio-group"
import { FormField } from "./form-field"
import { cn } from "@/lib/utils"

interface BaseFieldMeta {
  label?: string
  helperText?: string
  error?: string
  required?: boolean
  containerClassName?: string
}

/* 1. Text Input */
export interface TextInputProps
  extends Omit<InputProps, "error">,
    BaseFieldMeta {}

export const TextInput = React.forwardRef<HTMLInputElement, TextInputProps>(
  ({ label, helperText, error, required, containerClassName, id, ...props }, ref) => {
    const generatedId = React.useId()
    const inputId = id ?? generatedId
    return (
      <FormField
        label={label}
        htmlFor={inputId}
        required={required}
        error={error}
        helperText={helperText}
        className={containerClassName}
      >
        <Input
          ref={ref}
          id={inputId}
          type="text"
          required={required}
          error={Boolean(error)}
          aria-invalid={Boolean(error)}
          {...props}
        />
      </FormField>
    )
  }
)
TextInput.displayName = "TextInput"

/* 2. Number Input */
export interface NumberInputProps
  extends Omit<InputProps, "error" | "type">,
    BaseFieldMeta {
  showIcon?: boolean
}

export const NumberInput = React.forwardRef<HTMLInputElement, NumberInputProps>(
  (
    {
      label,
      helperText,
      error,
      required,
      containerClassName,
      showIcon = false,
      className,
      id,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId()
    const inputId = id ?? generatedId
    return (
      <FormField
        label={label}
        htmlFor={inputId}
        required={required}
        error={error}
        helperText={helperText}
        className={containerClassName}
      >
        <div className="relative">
          {showIcon && (
            <Hash className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          )}
          <Input
            ref={ref}
            id={inputId}
            type="number"
            required={required}
            error={Boolean(error)}
            aria-invalid={Boolean(error)}
            className={cn(showIcon && "pl-8", className)}
            {...props}
          />
        </div>
      </FormField>
    )
  }
)
NumberInput.displayName = "NumberInput"

/* 3. Email Input */
export interface EmailInputProps
  extends Omit<InputProps, "error" | "type">,
    BaseFieldMeta {}

export const EmailInput = React.forwardRef<HTMLInputElement, EmailInputProps>(
  ({ label, helperText, error, required, containerClassName, className, id, ...props }, ref) => {
    const generatedId = React.useId()
    const inputId = id ?? generatedId
    return (
      <FormField
        label={label}
        htmlFor={inputId}
        required={required}
        error={error}
        helperText={helperText}
        className={containerClassName}
      >
        <div className="relative">
          <Mail className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            ref={ref}
            id={inputId}
            type="email"
            required={required}
            error={Boolean(error)}
            aria-invalid={Boolean(error)}
            className={cn("pl-8", className)}
            {...props}
          />
        </div>
      </FormField>
    )
  }
)
EmailInput.displayName = "EmailInput"

/* 4. Phone Input */
export interface PhoneInputProps
  extends Omit<InputProps, "error" | "type">,
    BaseFieldMeta {}

export const PhoneInput = React.forwardRef<HTMLInputElement, PhoneInputProps>(
  ({ label, helperText, error, required, containerClassName, className, id, ...props }, ref) => {
    const generatedId = React.useId()
    const inputId = id ?? generatedId
    return (
      <FormField
        label={label}
        htmlFor={inputId}
        required={required}
        error={error}
        helperText={helperText}
        className={containerClassName}
      >
        <div className="relative">
          <Phone className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            ref={ref}
            id={inputId}
            type="tel"
            required={required}
            error={Boolean(error)}
            aria-invalid={Boolean(error)}
            className={cn("pl-8", className)}
            {...props}
          />
        </div>
      </FormField>
    )
  }
)
PhoneInput.displayName = "PhoneInput"

/* 5. Textarea Input */
export interface TextareaInputProps
  extends Omit<TextareaProps, "error">,
    BaseFieldMeta {}

export const TextareaInput = React.forwardRef<
  HTMLTextAreaElement,
  TextareaInputProps
>(({ label, helperText, error, required, containerClassName, id, ...props }, ref) => {
  const generatedId = React.useId()
  const inputId = id ?? generatedId
  return (
    <FormField
      label={label}
      htmlFor={inputId}
      required={required}
      error={error}
      helperText={helperText}
      className={containerClassName}
    >
      <Textarea
        ref={ref}
        id={inputId}
        required={required}
        error={Boolean(error)}
        aria-invalid={Boolean(error)}
        {...props}
      />
    </FormField>
  )
})
TextareaInput.displayName = "TextareaInput"

/* 6. Select Dropdown Input */
export interface SelectInputProps
  extends Omit<SelectProps, "error">,
    BaseFieldMeta {
  options: SelectOption[]
}

export const SelectInput = React.forwardRef<HTMLSelectElement, SelectInputProps>(
  ({ label, helperText, error, required, containerClassName, id, ...props }, ref) => {
    const generatedId = React.useId()
    const inputId = id ?? generatedId
    return (
      <FormField
        label={label}
        htmlFor={inputId}
        required={required}
        error={error}
        helperText={helperText}
        className={containerClassName}
      >
        <Select
          ref={ref}
          id={inputId}
          required={required}
          error={Boolean(error)}
          aria-invalid={Boolean(error)}
          {...props}
        />
      </FormField>
    )
  }
)
SelectInput.displayName = "SelectInput"

/* 7. Date Picker Input */
export interface DatePickerInputProps
  extends Omit<InputProps, "error" | "type">,
    BaseFieldMeta {
  clearable?: boolean
  onClear?: () => void
}

export const DatePickerInput = React.forwardRef<
  HTMLInputElement,
  DatePickerInputProps
>(
  (
    {
      label,
      helperText,
      error,
      required,
      containerClassName,
      clearable = false,
      onClear,
      className,
      id,
      value,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId()
    const inputId = id ?? generatedId
    return (
      <FormField
        label={label}
        htmlFor={inputId}
        required={required}
        error={error}
        helperText={helperText}
        className={containerClassName}
      >
        <div className="relative">
          <Calendar className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            ref={ref}
            id={inputId}
            type="date"
            value={value}
            required={required}
            error={Boolean(error)}
            aria-invalid={Boolean(error)}
            className={cn("pl-8", clearable && value && "pr-8", className)}
            {...props}
          />
          {clearable && value && onClear && (
            <button
              type="button"
              onClick={onClear}
              aria-label="Clear date"
              className="absolute right-2 top-2 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </FormField>
    )
  }
)
DatePickerInput.displayName = "DatePickerInput"

/* 8. Checkbox Input */
export interface CheckboxInputProps
  extends Omit<CheckboxProps, "error">,
    Omit<BaseFieldMeta, "label"> {
  label: string
  description?: string
}

export const CheckboxInput = React.forwardRef<
  HTMLInputElement,
  CheckboxInputProps
>(
  (
    {
      label,
      description,
      error,
      helperText,
      required,
      containerClassName,
      id,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId()
    const inputId = id ?? generatedId
    return (
      <div className={cn("space-y-1", containerClassName)}>
        <div className="flex items-start gap-2.5">
          <Checkbox
            ref={ref}
            id={inputId}
            error={Boolean(error)}
            className="mt-0.5"
            {...props}
          />
          <div className="flex flex-col">
            <label
              htmlFor={inputId}
              className="text-xs font-medium leading-tight text-foreground cursor-pointer"
            >
              {label}
              {required && (
                <span className="ml-0.5 text-destructive" aria-hidden="true">
                  *
                </span>
              )}
            </label>
            {description && (
              <span className="text-[11px] text-muted-foreground mt-0.5">
                {description}
              </span>
            )}
          </div>
        </div>
        {error ? (
          <p className="text-[11px] font-medium text-destructive" role="alert">
            {error}
          </p>
        ) : helperText ? (
          <p className="text-[11px] text-muted-foreground">{helperText}</p>
        ) : null}
      </div>
    )
  }
)
CheckboxInput.displayName = "CheckboxInput"

/* 9. Radio Group Input */
export interface RadioOption {
  label: string
  value: string
  description?: string
  disabled?: boolean
}

export interface RadioGroupInputProps
  extends Omit<RadioGroupProps, "children">,
    BaseFieldMeta {
  options: RadioOption[]
}

export const RadioGroupInput: React.FC<RadioGroupInputProps> = ({
  label,
  helperText,
  error,
  required,
  containerClassName,
  options,
  ...props
}) => {
  return (
    <FormField
      label={label}
      required={required}
      error={error}
      helperText={helperText}
      className={containerClassName}
    >
      <RadioGroup {...props}>
        {options.map((option) => (
          <RadioGroupItem
            key={option.value}
            value={option.value}
            label={option.label}
            description={option.description}
            disabled={option.disabled}
          />
        ))}
      </RadioGroup>
    </FormField>
  )
}
