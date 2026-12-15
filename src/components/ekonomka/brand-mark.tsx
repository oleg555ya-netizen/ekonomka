import { cn } from "@/lib/cn";

/** Compact EKONOMKA line used above a page title. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <p className={cn("text-sm font-bold tracking-wide text-primary uppercase", className)}>EKONOMKA</p>
  );
}
