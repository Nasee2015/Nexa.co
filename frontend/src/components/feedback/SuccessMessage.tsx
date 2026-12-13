import * as React from "react";
import { CheckCircle2 } from "lucide-react";
import { cn } from "@/utils";

export interface SuccessMessageProps {
  title?: string;
  message: string;
  className?: string;
}

export const SuccessMessage: React.FC<SuccessMessageProps> = ({
  title,
  message,
  className,
}) => {
  if (!message) {
    return null;
  }

  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-2.5 rounded-lg border border-success/30 bg-success/10 px-3.5 py-2.5 text-sm text-success",
        className,
      )}
    >
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        <p className="text-xs sm:text-sm">{message}</p>
      </div>
    </div>
  );
};
