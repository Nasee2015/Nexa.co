import * as React from "react"
import { Check, ChevronDown, Filter, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

export interface FilterOption {
  label: string
  value: string
  count?: number
}

export interface FilterDropdownProps {
  label: string
  options: FilterOption[]
  selectedValues: string[]
  onSelectionChange: (values: string[]) => void
  multiple?: boolean
  allLabel?: string
  align?: "start" | "center" | "end"
  className?: string
}

export const FilterDropdown: React.FC<FilterDropdownProps> = ({
  label,
  options,
  selectedValues,
  onSelectionChange,
  multiple = false,
  allLabel = "All",
  align = "start",
  className,
}) => {
  const activeCount = selectedValues.length

  const toggleValue = (val: string) => {
    if (multiple) {
      if (selectedValues.includes(val)) {
        onSelectionChange(selectedValues.filter((item) => item !== val))
      } else {
        onSelectionChange([...selectedValues, val])
      }
      return
    }

    if (selectedValues.includes(val)) {
      onSelectionChange([])
    } else {
      onSelectionChange([val])
    }
  }

  const singleSelectedLabel =
    !multiple && activeCount === 1
      ? options.find((o) => o.value === selectedValues[0])?.label
      : undefined

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn(
            "h-9 gap-1.5 border-dashed bg-background text-xs font-medium",
            activeCount > 0 && "border-solid border-primary/50 bg-primary/5",
            className
          )}
        >
          <Filter className="h-3.5 w-3.5 text-muted-foreground" />
          <span>{label}</span>
          {singleSelectedLabel ? (
            <Badge
              variant="secondary"
              className="ml-0.5 rounded px-1.5 py-0 text-[10px] font-semibold"
            >
              {singleSelectedLabel}
            </Badge>
          ) : activeCount > 0 ? (
            <Badge
              variant="default"
              className="ml-0.5 rounded px-1.5 py-0 text-[10px] font-semibold"
            >
              {activeCount}
            </Badge>
          ) : null}
          <ChevronDown className="ml-0.5 h-3.5 w-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-56">
        <DropdownMenuLabel className="flex items-center justify-between">
          <span>Filter by {label}</span>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={() => onSelectionChange([])}
              className="inline-flex items-center gap-1 text-[11px] font-normal text-primary hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        {!multiple && (
          <DropdownMenuItem
            onClick={() => onSelectionChange([])}
            className="flex items-center justify-between text-xs"
          >
            <span>{allLabel}</span>
            {activeCount === 0 && <Check className="h-3.5 w-3.5 text-primary" />}
          </DropdownMenuItem>
        )}

        {options.map((opt) => {
          const isChecked = selectedValues.includes(opt.value)
          if (multiple) {
            return (
              <DropdownMenuCheckboxItem
                key={opt.value}
                checked={isChecked}
                onCheckedChange={() => toggleValue(opt.value)}
                className="text-xs cursor-pointer"
              >
                <span className="flex-1 truncate">{opt.label}</span>
                {opt.count !== undefined && (
                  <span className="ml-2 text-[11px] text-muted-foreground">
                    {opt.count}
                  </span>
                )}
              </DropdownMenuCheckboxItem>
            )
          }

          return (
            <DropdownMenuItem
              key={opt.value}
              onClick={() => toggleValue(opt.value)}
              className="flex items-center justify-between text-xs"
            >
              <span className="truncate">{opt.label}</span>
              <div className="flex items-center gap-2">
                {opt.count !== undefined && (
                  <span className="text-[11px] text-muted-foreground">
                    {opt.count}
                  </span>
                )}
                {isChecked && <Check className="h-3.5 w-3.5 text-primary" />}
              </div>
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
