import type { HTMLAttributes, Ref } from "react";
import { cn } from "@/lib/cn.ts";

export function Card({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { ref?: Ref<HTMLDivElement> }) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900",
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    // eslint-disable-next-line jsx-a11y/heading-has-content -- content is supplied via children in props
    <h2
      className={cn(
        "font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50",
        className,
      )}
      {...props}
    />
  );
}
