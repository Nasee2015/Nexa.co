import * as React from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/utils";

export interface MultiStatusOption {
  readonly value: string;
  readonly label: string;
}

export interface MultiStatusFilterProps {
  readonly id?: string;
  readonly label?: string;
  readonly placeholder?: string;
  readonly options: readonly MultiStatusOption[];
  readonly value: readonly string[];
  readonly onChange: (nextValues: string[]) => void;
  readonly className?: string;
}

export const MultiStatusFilter: React.FC<MultiStatusFilterProps> = ({
  id,
  label = "Filter Lead Status",
  placeholder = "All Lead Statuses",
  options,
  value,
  onChange,
  className,
}) => {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const selectedSet = React.useMemo(() => new Set(value), [value]);

  const toggleOption = (optionValue: string) => {
    if (selectedSet.has(optionValue)) {
      onChange(value.filter((v) => v !== optionValue));
    } else {
      onChange([...value, optionValue]);
    }
  };

  const buttonSummary = React.useMemo(() => {
    if (value.length === 0) return placeholder;
    if (value.length === 1) {
      return options.find((o) => o.value === value[0])?.label ?? value[0];
    }
    return `${value.length} Statuses Selected`;
  }, [options, placeholder, value]);

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        id={id}
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "flex h-8 w-full items-center justify-between gap-2 rounded-lg border px-2.5 text-xs font-medium transition-colors focus:border-primary focus:outline-none",
          value.length > 0
            ? "border-primary bg-blue-50 text-primary"
            : "border-border bg-white text-foreground hover:bg-secondary/40",
        )}
      >
        <span className="truncate">{buttonSummary}</span>
        <span className="flex shrink-0 items-center gap-1">
          {value.length > 0 ? (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear selected statuses"
              onClick={(e) => {
                e.stopPropagation();
                onChange([]);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange([]);
                }
              }}
              className="rounded p-0.5 text-primary hover:bg-blue-100"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </span>
          ) : null}
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-muted-foreground transition-transform",
              open ? "rotate-180" : "",
            )}
            aria-hidden="true"
          />
        </span>
      </button>

      {open ? (
        <div
          role="listbox"
          aria-multiselectable="true"
          aria-label={label}
          className="absolute left-0 z-40 mt-1.5 w-60 rounded-xl border border-border bg-white p-1.5 shadow-lg sm:left-auto sm:right-0"
        >
          <div className="flex items-center justify-between border-b border-border/70 px-2 py-1.5">
            <span className="text-[11px] font-semibold text-foreground">
              Select Status (2+ allowed)
            </span>
            {value.length > 0 ? (
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-[11px] font-medium text-primary hover:underline"
              >
                Clear ({value.length})
              </button>
            ) : null}
          </div>
          <div className="mt-1 max-h-60 space-y-0.5 overflow-y-auto">
            {options.map((opt) => {
              const checked = selectedSet.has(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={checked}
                  onClick={() => toggleOption(opt.value)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors",
                    checked
                      ? "bg-blue-50 font-semibold text-primary"
                      : "text-foreground hover:bg-secondary/60",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                      checked
                        ? "border-primary bg-primary text-white"
                        : "border-slate-300 bg-white",
                    )}
                  >
                    {checked ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                  </span>
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
};
