import { ChevronDown } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  wrapperClassName?: string;
}

/**
 * Styled native select with appearance-none, generous right padding (pr-9),
 * text truncation, and an aligned chevron icon so long labels never collide.
 */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, wrapperClassName, children, ...props }, ref) => {
    return (
      <div className={cn("relative w-full min-w-0", wrapperClassName)}>
        <select
          ref={ref}
          className={cn(
            "flex min-h-[44px] w-full appearance-none truncate rounded-lg border border-[var(--line)] bg-white py-2 pl-3 pr-9 text-sm font-medium text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-brand)] disabled:cursor-not-allowed disabled:opacity-60",
            className,
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[var(--muted-ink)]"
          aria-hidden="true"
        />
      </div>
    );
  },
);
Select.displayName = "Select";
