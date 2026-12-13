import { normalizePhoneNumber } from "./phone";

export type FieldValidator<TValue = string> = (value: TValue) => string | null;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRequired(label: string): FieldValidator<unknown> {
  return (value) => {
    if (value === null || value === undefined) {
      return `${label} is required.`;
    }
    if (typeof value === "string" && value.trim().length === 0) {
      return `${label} is required.`;
    }
    if (Array.isArray(value) && value.length === 0) {
      return `${label} requires at least one selection.`;
    }
    return null;
  };
}

export function validateEmail(label = "Email"): FieldValidator<string> {
  return (value) => {
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }
    return EMAIL_PATTERN.test(trimmed)
      ? null
      : `Enter a valid ${label.toLowerCase()} address.`;
  };
}

export function validatePhone(label = "Phone number"): FieldValidator<string> {
  return (value) => {
    const normalized = normalizePhoneNumber(value);
    if (!normalized) {
      return null;
    }
    const digitCount = normalized.replace(/\D/g, "").length;
    if (digitCount < 10 || digitCount > 15) {
      return `${label} must contain between 10 and 15 digits.`;
    }
    return null;
  };
}

export function validateNumberRange(
  label: string,
  options: { min?: number; max?: number } = {},
): FieldValidator<string | number> {
  return (value) => {
    if (value === "" || value === null || value === undefined) {
      return null;
    }
    const numeric = typeof value === "number" ? value : Number(value);
    if (Number.isNaN(numeric)) {
      return `${label} must be a valid number.`;
    }
    if (options.min !== undefined && numeric < options.min) {
      return `${label} must be at least ${options.min}.`;
    }
    if (options.max !== undefined && numeric > options.max) {
      return `${label} must not exceed ${options.max}.`;
    }
    return null;
  };
}

export function validateDateRange(
  startDate: string,
  endDate: string,
): string | null {
  if (!startDate || !endDate) {
    return null;
  }
  if (endDate < startDate) {
    return "End date must be on or after the start date.";
  }
  return null;
}

export type ValidationRules<T extends Record<string, unknown>> = {
  [K in keyof T]?: FieldValidator<T[K]>[];
};

export type ValidationErrors<T extends Record<string, unknown>> = Partial<
  Record<keyof T, string>
>;

export function validateRecordFields<T extends Record<string, unknown>>(
  values: T,
  rules: ValidationRules<T>,
): ValidationErrors<T> {
  const errors: ValidationErrors<T> = {};

  for (const key of Object.keys(rules) as (keyof T)[]) {
    const validators = rules[key];
    if (!validators) {
      continue;
    }
    for (const validator of validators) {
      const error = validator(values[key]);
      if (error) {
        errors[key] = error;
        break;
      }
    }
  }

  return errors;
}
