import type { ErrorComponentProps } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { getLanguage, translate } from "@/lib/ekonomka/i18n";
import { BrandMark } from "@/components/ekonomka/brand-mark";

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return translate(getLanguage(), "error.fallback");
}

export function AppErrorComponent({ error }: ErrorComponentProps) {
  const title = translate(getLanguage(), "error.title");
  return (
    <main
      className={
        "flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center " +
        "bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50"
      }
    >
      <span className="text-red-500" aria-hidden="true">
        <TriangleAlert className="size-10" strokeWidth={2} />
      </span>
      <BrandMark />
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="max-w-md text-sm break-words text-zinc-500 dark:text-zinc-400">{errorMessage(error)}</p>
    </main>
  );
}