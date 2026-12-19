import * as React from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, type SelectOption } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/utils";
import { FormField } from "./FormField";

export interface BaseFieldProps<TValue> {
  id?: string;
  label?: string;
  value: TValue;
  onChange: (value: TValue) => void;
  required?: boolean;
  error?: string | null;
  hint?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export const TextInputField: React.FC<BaseFieldProps<string>> = ({
  id,
  label,
  value,
  onChange,
  required,
  error,
  hint,
  placeholder,
  disabled,
  className,
}) => (
  <FormField id={id} label={label} required={required} error={error} hint={hint} className={className}>
    <Input
      id={id}
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      disabled={disabled}
      required={required}
      error={Boolean(error)}
    />
  </FormField>
);

export const EmailInputField: React.FC<BaseFieldProps<string>> = ({
  id,
  label,
  value,
  onChange,
  required,
  error,
  hint,
  placeholder = "name@organization.org",
  disabled,
  className,
}) => (
  <FormField id={id} label={label} required={required} error={error} hint={hint} className={className}>
    <Input
      id={id}
      type="email"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      disabled={disabled}
      required={required}
      error={Boolean(error)}
    />
  </FormField>
);

export const PhoneInputField: React.FC<BaseFieldProps<string>> = ({
  id,
  label,
  value,
  onChange,
  required,
  error,
  hint,
  placeholder = "+91 98765 43210",
  disabled,
  className,
}) => (
  <FormField id={id} label={label} required={required} error={error} hint={hint} className={className}>
    <Input
      id={id}
      type="tel"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      disabled={disabled}
      required={required}
      error={Boolean(error)}
    />
  </FormField>
);

export interface NumberInputFieldProps extends BaseFieldProps<string> {
  min?: number;
  max?: number;
  step?: number;
}

export const NumberInputField: React.FC<NumberInputFieldProps> = ({
  id,
  label,
  value,
  onChange,
  required,
  error,
  hint,
  placeholder,
  disabled,
  min,
  max,
  step,
  className,
}) => (
  <FormField id={id} label={label} required={required} error={error} hint={hint} className={className}>
    <Input
      id={id}
      type="number"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      disabled={disabled}
      required={required}
      error={Boolean(error)}
    />
  </FormField>
);

export interface DatePickerFieldProps extends BaseFieldProps<string> {
  min?: string;
  max?: string;
}

export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  id,
  label,
  value,
  onChange,
  required,
  error,
  hint,
  disabled,
  min,
  max,
  className,
}) => (
  <FormField id={id} label={label} required={required} error={error} hint={hint} className={className}>
    <Input
      id={id}
      type="date"
      value={value}
      min={min}
      max={max}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      required={required}
      error={Boolean(error)}
      className="w-full min-w-0 max-w-full"
    />
  </FormField>
);

export interface DateRangeValue {
  startDate: string;
  endDate: string;
}

export const DateRangePickerField: React.FC<BaseFieldProps<DateRangeValue>> = ({
  id,
  label,
  value,
  onChange,
  required,
  error,
  hint,
  disabled,
  className,
}) => (
  <FormField id={id ? `${id}-start` : undefined} label={label} required={required} error={error} hint={hint} className={className}>
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <Input
        id={id ? `${id}-start` : undefined}
        aria-label={label ? `${label} start date` : "Start date"}
        type="date"
        value={value.startDate}
        onChange={(e) => onChange({ ...value, startDate: e.target.value })}
        disabled={disabled}
        error={Boolean(error)}
      />
      <Input
        id={id ? `${id}-end` : undefined}
        aria-label={label ? `${label} end date` : "End date"}
        type="date"
        value={value.endDate}
        min={value.startDate || undefined}
        onChange={(e) => onChange({ ...value, endDate: e.target.value })}
        disabled={disabled}
        error={Boolean(error)}
      />
    </div>
  </FormField>
);

export interface TextareaFieldProps extends BaseFieldProps<string> {
  rows?: number;
}

export const TextareaField: React.FC<TextareaFieldProps> = ({
  id,
  label,
  value,
  onChange,
  required,
  error,
  hint,
  placeholder,
  disabled,
  rows = 3,
  className,
}) => (
  <FormField id={id} label={label} required={required} error={error} hint={hint} className={className}>
    <Textarea
      id={id}
      value={value}
      rows={rows}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      disabled={disabled}
      required={required}
      error={Boolean(error)}
    />
  </FormField>
);

export interface SelectFieldProps extends BaseFieldProps<string> {
  options: SelectOption[];
}

export const SelectField: React.FC<SelectFieldProps> = ({
  id,
  label,
  value,
  onChange,
  options,
  required,
  error,
  hint,
  placeholder = "Select an option...",
  disabled,
  className,
}) => (
  <FormField id={id} label={label} required={required} error={error} hint={hint} className={className}>
    <Select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      options={options}
      placeholder={placeholder}
      disabled={disabled}
      required={required}
      error={Boolean(error)}
    />
  </FormField>
);

export interface MultiSelectFieldProps extends BaseFieldProps<string[]> {
  options: SelectOption[];
}

export const MultiSelectField: React.FC<MultiSelectFieldProps> = ({
  id,
  label,
  value,
  onChange,
  options,
  required,
  error,
  hint,
  placeholder = "Select options...",
  disabled,
  className,
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const toggleValue = (optionValue: string) => {
    if (disabled) {
      return;
    }
    if (value.includes(optionValue)) {
      onChange(value.filter((item) => item !== optionValue));
    } else {
      onChange([...value, optionValue]);
    }
  };

  const selectedOptions = options.filter((opt) => value.includes(opt.value));

  return (
    <FormField id={id} label={label} required={required} error={error} hint={hint} className={className}>
      <div ref={containerRef} className="relative">
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
          className={cn(
            "flex min-h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
            error && "border-destructive focus-visible:ring-destructive",
          )}
        >
          <div className="flex flex-1 flex-wrap items-center gap-1.5">
            {selectedOptions.length > 0 ? (
              selectedOptions.map((item) => (
                <Badge key={item.value} variant="secondary" className="gap-1 pr-1 text-xs">
                  <span>{item.label}</span>
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={`Remove ${item.label}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleValue(item.value);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        event.stopPropagation();
                        toggleValue(item.value);
                      }
                    }}
                    className="rounded-xs p-0.5 hover:bg-background"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </span>
                </Badge>
              ))
            ) : (
              <span className="text-muted-foreground">{placeholder}</span>
            )}
          </div>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>

        {isOpen ? (
          <div className="absolute left-0 top-full z-40 mt-1 max-h-52 w-full overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-sm">
            {options.map((option) => {
              const checked = value.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  disabled={option.disabled}
                  onClick={() => toggleValue(option.value)}
                  className="flex w-full items-center justify-between rounded-sm px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-secondary disabled:opacity-50"
                >
                  <span>{option.label}</span>
                  {checked ? <Check className="h-4 w-4 text-primary" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </FormField>
  );
};

export const CheckboxField: React.FC<BaseFieldProps<boolean>> = ({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  disabled,
  className,
}) => (
  <FormField error={error} hint={hint} className={className}>
    <div className="flex items-center gap-2.5 pt-1">
      <Checkbox
        id={id}
        checked={value}
        onCheckedChange={(checked) => onChange(checked === true)}
        disabled={disabled}
      />
      {label ? (
        <Label htmlFor={id} className="cursor-pointer text-sm font-medium text-foreground">
          {label}
        </Label>
      ) : null}
    </div>
  </FormField>
);

export interface RadioGroupFieldProps extends BaseFieldProps<string> {
  options: SelectOption[];
  orientation?: "horizontal" | "vertical";
}

export const RadioGroupField: React.FC<RadioGroupFieldProps> = ({
  id,
  label,
  value,
  onChange,
  options,
  orientation = "horizontal",
  required,
  error,
  hint,
  disabled,
  className,
}) => (
  <FormField id={id} label={label} required={required} error={error} hint={hint} className={className}>
    <RadioGroup
      value={value}
      onValueChange={onChange}
      orientation={orientation}
      disabled={disabled}
      className={orientation === "horizontal" ? "flex flex-wrap gap-4" : "space-y-2"}
    >
      {options.map((option) => {
        const itemId = id ? `${id}-${option.value}` : `radio-${option.value}`;
        return (
          <div key={option.value} className="flex items-center gap-2">
            <RadioGroupItem value={option.value} id={itemId} disabled={option.disabled} />
            <Label htmlFor={itemId} className="cursor-pointer text-sm font-normal text-foreground">
              {option.label}
            </Label>
          </div>
        );
      })}
    </RadioGroup>
  </FormField>
);

export const SwitchField: React.FC<BaseFieldProps<boolean>> = ({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  disabled,
  className,
}) => (
  <FormField error={error} hint={hint} className={className}>
    <div className="flex items-center justify-between rounded-md border border-border bg-secondary/50 px-3 py-2">
      {label ? (
        <Label htmlFor={id} className="cursor-pointer text-sm font-medium text-foreground">
          {label}
        </Label>
      ) : null}
      <Switch
        id={id}
        checked={value}
        onCheckedChange={onChange}
        disabled={disabled}
      />
    </div>
  </FormField>
);
