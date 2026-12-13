import { Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/utils";

export interface LoadingStateProps {
  label?: string;
  rows?: number;
  variant?: "spinner" | "skeleton";
  className?: string;
}

export function LoadingState({
  label = "Loading view...",
  rows = 3,
  variant = "skeleton",
  className,
}: LoadingStateProps) {
  if (variant === "spinner") {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card px-6 py-10 text-sm text-muted-foreground",
          className,
        )}
      >
        <Loader2 className="h-6 w-6 animate-spin text-foreground" aria-hidden="true" />
        <span>{label}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={cn("space-y-3 rounded-lg border border-border bg-card p-4", className)}
    >
      <Skeleton className="h-5 w-1/3" />
      {Array.from({ length: Math.max(1, rows) }).map((_, index) => (
        <Skeleton key={index} className="h-10 w-full" />
      ))}
    </div>
  );
}
