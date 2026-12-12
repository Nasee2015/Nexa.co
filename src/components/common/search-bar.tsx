import * as React from "react"
import { Search, X } from "lucide-react"
import { Input, type InputProps } from "@/components/ui/input"
import { cn } from "@/lib/utils"

export interface SearchBarProps
  extends Omit<InputProps, "value" | "onChange" | "type"> {
  value: string
  onValueChange: (value: string) => void
  onClear?: () => void
  containerClassName?: string
}

export const SearchBar = React.forwardRef<HTMLInputElement, SearchBarProps>(
  (
    {
      value,
      onValueChange,
      onClear,
      placeholder = "Search...",
      containerClassName,
      className,
      ...props
    },
    ref
  ) => {
    const handleClear = () => {
      onValueChange("")
      onClear?.()
    }

    return (
      <div className={cn("relative w-full", containerClassName)}>
        <Search
          className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          ref={ref}
          type="search"
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          placeholder={placeholder}
          className={cn("pl-8 pr-8 bg-background", className)}
          {...props}
        />
        {value.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear search"
            className="absolute right-2 top-2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    )
  }
)
SearchBar.displayName = "SearchBar"
