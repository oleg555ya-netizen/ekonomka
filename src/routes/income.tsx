import { createFileRoute } from "@tanstack/react-router";
import { IncomeView } from "@/components/ekonomka/income-view";

export const Route = createFileRoute("/income")({ component: IncomeView });
