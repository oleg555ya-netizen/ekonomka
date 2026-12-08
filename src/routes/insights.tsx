import { createFileRoute } from "@tanstack/react-router";
import { InsightsView } from "@/components/ekonomka/insights-view";

export const Route = createFileRoute("/insights")({ component: InsightsView });
